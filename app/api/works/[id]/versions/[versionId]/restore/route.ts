import { randomUUID } from "node:crypto";
import { findWork, versionsOf, withDB } from "@/lib/store";
import { fail, ok } from "@/lib/api";
import { validateWork } from "@/lib/patch";
import type { Version } from "@/lib/types";

/** 把某个历史版本恢复成新的草稿：不删除任何版本，只追加一个新的 revision。 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string; versionId: string }> }) {
  const { id, versionId } = await ctx.params;

  const result = await withDB((db) => {
    const work = findWork(db, id);
    const version = db.versions.find((v) => v.id === versionId && v.workId === id);
    if (!work || !version) return { kind: "missing" as const };

    const snapshot = structuredClone(version.snapshot);
    const issues = validateWork(snapshot);
    if (issues.length) return { kind: "invalid" as const, issues };

    Object.assign(work, snapshot);
    work.revision += 1;
    work.updatedAt = new Date().toISOString();

    const versionNo = versionsOf(db, id).length + 1;
    const short = version.label.replace(/^v\d+\s*·\s*/, "");
    const restored: Version = {
      id: `ver_${randomUUID().slice(0, 8)}`,
      workId: id,
      label: `v${versionNo} · 恢复自 ${short}`,
      revision: work.revision,
      createdAt: new Date().toISOString(),
      snapshot: structuredClone(work),
    };
    db.versions.push(restored);
    return { kind: "ok" as const, work, version: restored, versions: versionsOf(db, id) };
  });

  if (result.kind === "missing") return fail(404, "not_found", "作品或版本不存在");
  if (result.kind === "invalid") return fail(422, "invalid_version", "该版本数据已损坏，无法恢复", { issues: result.issues });
  return ok(result);
}
