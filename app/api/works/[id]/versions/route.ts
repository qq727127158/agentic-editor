import { randomUUID } from "node:crypto";
import { findWork, versionsOf, withDB } from "@/lib/store";
import { fail, ok, readBody } from "@/lib/api";
import type { Version } from "@/lib/types";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const versions = await withDB((db) => versionsOf(db, id));
  return ok({ versions });
}

/** 手动打一个快照（不改变 revision），用于「把当前草稿存成可试玩版本」。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await readBody<{ label?: string }>(req);
  const version = await withDB((db) => {
    const work = findWork(db, id);
    if (!work) return null;
    const versionNo = versionsOf(db, id).length + 1;
    const v: Version = {
      id: `ver_${randomUUID().slice(0, 8)}`,
      workId: id,
      label: body?.label?.trim() || `v${versionNo} · 手动快照`,
      revision: work.revision,
      createdAt: new Date().toISOString(),
      snapshot: structuredClone(work),
    };
    db.versions.push(v);
    return v;
  });
  if (!version) return fail(404, "not_found", "作品不存在");
  return ok({ version }, { status: 201 });
}
