import { withDB } from "@/lib/store";
import { fail, ok } from "@/lib/api";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const data = await withDB((db) => {
    const session = db.sessions.find((s) => s.id === id);
    if (!session) return null;
    const version = db.versions.find((v) => v.id === session.versionId);
    if (!version) return null;
    return { session, work: version.snapshot, versionLabel: version.label };
  });
  if (!data) return fail(404, "not_found", "会话不存在");
  return ok(data);
}
