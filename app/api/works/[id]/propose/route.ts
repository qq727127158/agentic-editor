import { randomUUID } from "node:crypto";
import { findWork, readOnlyDB, withDB } from "@/lib/store";
import { fail, ok, readBody, errorMessage } from "@/lib/api";
import { proposeChanges } from "@/lib/agent";
import { applyPatch } from "@/lib/patch";
import { llmConfigFromRequest } from "@/lib/llm-request";
import type { Proposal, Work } from "@/lib/types";

interface Body {
  instruction?: string;
  baseRevision?: number;
  focus?: { pageId?: string; elementId?: string };
  engine?: "auto" | "mock";
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await readBody<Body>(req);
  const instruction = body?.instruction?.trim();
  if (!instruction) return fail(400, "instruction_required", "请先写一条修改指令");
  if (typeof body?.baseRevision !== "number")
    return fail(400, "base_revision_required", "缺少 baseRevision（用于检测草稿是否已变化）");

  // 1. 读快照（不占锁）
  const snapshot = await readOnlyDB((db) => findWork(db, id));
  if (!snapshot) return fail(404, "not_found", "作品不存在");
  if (snapshot.revision !== body.baseRevision)
    return fail(409, "stale_draft", `草稿已变化：你基于 v${body.baseRevision}，当前是 v${snapshot.revision}`, {
      currentRevision: snapshot.revision,
    });

  // 2. 调模型生成改动（锁外执行，避免阻塞其它请求）
  let generated;
  try {
    generated = await proposeChanges(
      structuredClone(snapshot) as Work,
      instruction,
      body.focus,
      body.engine,
      llmConfigFromRequest(req),
    );
  } catch (e) {
    return fail(502, "propose_failed", errorMessage(e));
  }

  // 3. 落库前再确认一次版本没被动过，并做一次 dry-run 校验
  const result = await withDB((db) => {
    const work = findWork(db, id);
    if (!work) return { kind: "missing" as const };
    if (work.revision !== body.baseRevision) return { kind: "stale" as const, currentRevision: work.revision };

    const dry = applyPatch(work, generated.operations);
    const proposal: Proposal = {
      id: `prop_${randomUUID().slice(0, 8)}`,
      workId: id,
      instruction,
      baseRevision: work.revision,
      status: "pending",
      rationale: generated.rationale,
      operations: generated.operations,
      changes: dry.changes,
      issues: dry.issues,
      provider: generated.provider,
      createdAt: new Date().toISOString(),
    };
    db.proposals.push(proposal);
    return { kind: "ok" as const, proposal, currentRevision: work.revision };
  });

  if (result.kind === "missing") return fail(404, "not_found", "作品不存在");
  if (result.kind === "stale")
    return fail(409, "stale_draft", `草稿已变化：当前是 v${result.currentRevision}`, {
      currentRevision: result.currentRevision,
    });
  return ok({ proposal: result.proposal, currentRevision: result.currentRevision });
}
