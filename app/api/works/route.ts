import { randomUUID } from "node:crypto";
import { withDB } from "@/lib/store";
import { createSeedWork } from "@/lib/seed";
import { ok, readBody } from "@/lib/api";
import type { Version } from "@/lib/types";

export async function GET() {
  const works = await withDB((db) =>
    db.works.map((w) => ({
      id: w.id,
      title: w.title,
      logline: w.logline,
      revision: w.revision,
      updatedAt: w.updatedAt,
      pages: w.pages.length,
      versions: db.versions.filter((v) => v.workId === w.id).length,
    })),
  );
  return ok({ works });
}

export async function POST(req: Request) {
  const body = await readBody<{ title?: string }>(req);
  const title = body?.title?.trim();
  const created = await withDB((db) => {
    const work = createSeedWork();
    work.id = `work_${randomUUID().slice(0, 8)}`;
    if (title) work.title = title;
    work.revision = 1;
    const version: Version = {
      id: `ver_${randomUUID().slice(0, 8)}`,
      workId: work.id,
      label: "v1 · 初始版",
      revision: 1,
      createdAt: new Date().toISOString(),
      snapshot: structuredClone(work),
    };
    db.works.push(work);
    db.versions.push(version);
    return { work, version };
  });
  return ok(created, { status: 201 });
}
