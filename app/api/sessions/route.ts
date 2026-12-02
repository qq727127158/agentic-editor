import { randomUUID } from "node:crypto";
import { findWork, withDB } from "@/lib/store";
import { fail, ok, readBody } from "@/lib/api";
import { initialSessionState, message } from "@/lib/runtime";
import type { Session } from "@/lib/types";

export async function POST(req: Request) {
  const body = await readBody<{ workId?: string; versionId?: string }>(req);
  if (!body?.workId || !body?.versionId) return fail(400, "missing_params", "需要 workId 和 versionId");

  const data = await withDB((db) => {
    const work = findWork(db, body.workId as string);
    const version = db.versions.find((v) => v.id === body.versionId && v.workId === body.workId);
    if (!work || !version) return null;
    const session: Session = {
      id: `ses_${randomUUID().slice(0, 8)}`,
      workId: work.id,
      versionId: version.id,
      versionLabel: version.label,
      state: initialSessionState(version.snapshot),
      messages: [
        message("system", version.snapshot.opening.narration),
        message("character", version.snapshot.opening.firstMessage),
      ],
      turns: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.sessions.push(session);
    return { session, work: version.snapshot, versionLabel: version.label };
  });
  if (!data) return fail(404, "not_found", "作品或版本不存在");
  return ok(data, { status: 201 });
}
