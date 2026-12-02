import { randomUUID } from "node:crypto";
import { findWork, versionsOf, withDB } from "@/lib/store";
import { fail, ok, readBody } from "@/lib/api";
import { applyPatch } from "@/lib/patch";
import { newVersionLabel } from "@/lib/seed";
import type { PatchOp, Version } from "@/lib/types";

interface Body {
  baseRevision?: number;
  proposalId?: string;
  ops?: PatchOp[];
  label?: string;
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await readBody<Body>(req);
  if (!body || typeof body.baseRevision !== "number")
    return fail(400, "base_revision_required", "缺少 baseRevision");
  if (!body.proposalId && !Array.isArray(body.ops))
    return fail(400, "ops_required", "需要 proposalId 或 ops");

  const result = await withDB((db) => {
    const work = findWork(db, id);
    if (!work) return { kind: "missing" as const };
    if (work.revision !== body.baseRevision)
      return { kind: "stale" as const, currentRevision: work.revision };

    const proposal = body.proposalId ? db.proposals.find((p) => p.id === body.proposalId) : undefined;
    if (body.proposalId && !proposal) return { kind: "proposal_missing" as const };
    if (proposal && proposal.workId !== id) return { kind: "proposal_missing" as const };
    if (proposal && proposal.status === "applied") return { kind: "already_applied" as const };

    const ops = proposal ? proposal.operations : (body.ops as PatchOp[]);
    const dry = applyPatch(work, ops);
    if (dry.issues.length) {
      return { kind: "invalid" as const, issues: dry.issues };
    }

    Object.assign(work, dry.work);
    work.revision += 1;
    work.updatedAt = new Date().toISOString();

    const versionNo = versionsOf(db, id).length + 1;
    const label = body.label || (proposal ? newVersionLabel(versionNo, proposal.instruction) : `v${versionNo} · 手动调整`);
    const version: Version = {
      id: `ver_${randomUUID().slice(0, 8)}`,
      workId: id,
      label,
      revision: work.revision,
      createdAt: new Date().toISOString(),
      snapshot: structuredClone(work),
    };
    db.versions.push(version);
    if (proposal) proposal.status = "applied";
    return { kind: "ok" as const, work, changes: dry.changes, version, versions: versionsOf(db, id) };
  });

  if (result.kind === "missing") return fail(404, "not_found", "作品不存在");
  if (result.kind === "stale")
    return fail(409, "stale_draft", `草稿已变化：当前是 v${result.currentRevision}，请重新生成改动`, {
      currentRevision: result.currentRevision,
    });
  if (result.kind === "proposal_missing") return fail(404, "proposal_missing", "改动提案不存在或不属于该作品");
  if (result.kind === "already_applied") return fail(409, "already_applied", "这条提案已经应用过了");
  if (result.kind === "invalid") return fail(422, "invalid_patch", "改动无法应用", { issues: result.issues });
  return ok(result);
}
