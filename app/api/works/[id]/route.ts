import { findWork, versionsOf, withDB } from "@/lib/store";
import { fail, ok } from "@/lib/api";
import { llmConfigured, llmInfo } from "@/lib/llm";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const data = await withDB((db) => {
    const work = findWork(db, id);
    if (!work) return null;
    return {
      work,
      versions: versionsOf(db, work.id),
      proposals: db.proposals
        .filter((p) => p.workId === work.id)
        .slice(-12)
        .reverse(),
    };
  });
  if (!data) return fail(404, "not_found", "作品不存在");
  return ok({ ...data, llm: { configured: llmConfigured(), ...llmInfo() } });
}
