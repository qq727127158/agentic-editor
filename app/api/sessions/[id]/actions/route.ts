import { withDB } from "@/lib/store";
import { fail, ok, readBody } from "@/lib/api";
import { runAction } from "@/lib/runtime";
import type { Session } from "@/lib/types";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await readBody<{ actionId?: string; elementId?: string }>(req);
  const actionId = body?.actionId;
  if (!actionId) return fail(400, "action_required", "缺少 actionId");

  const result = await withDB((db) => {
    const session = db.sessions.find((s) => s.id === id);
    if (!session) return { kind: "missing" as const };
    const version = db.versions.find((v) => v.id === session.versionId);
    if (!version) return { kind: "version_missing" as const };

    const temp = structuredClone(session) as Session;
    const res = runAction(version.snapshot, temp, actionId);
    if (!res.ok) return { kind: "action_failed" as const, message: res.error ?? "动作执行失败" };

    Object.assign(session, temp);
    session.updatedAt = new Date().toISOString();
    return { kind: "ok" as const, session, result: res };
  });

  if (result.kind === "missing") return fail(404, "not_found", "会话不存在");
  if (result.kind === "version_missing") return fail(404, "version_missing", "版本不存在");
  if (result.kind === "action_failed") return fail(400, "action_failed", result.message);
  return ok(result);
}
