import fs from "node:fs/promises";
import path from "node:path";
import { withDB } from "@/lib/store";
import { readBody } from "@/lib/api";
import { buildDemoDB, demoSummary } from "@/lib/demo";
import { fail, ok } from "@/lib/api";

/**
 * 一键重置演示数据：备份当前 db.json，然后回到 v1 + 三步脚本改动的确定状态。
 * 仅用于本机演示，生产环境应关闭。
 */
export async function POST(req: Request) {
  if (process.env.ALLOW_DEMO_RESET === "false") return fail(403, "disabled", "演示重置已关闭");

  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
  const dbFile = path.join(dataDir, "db.json");
  let backup: string | null = null;
  try {
    const raw = await fs.readFile(dbFile, "utf8");
    await fs.mkdir(path.join(dataDir, "backups"), { recursive: true });
    backup = path.join(dataDir, "backups", `db-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    await fs.writeFile(backup, raw, "utf8");
  } catch {
    backup = null;
  }

  const body = await readBody<{ mode?: "initial" | "full" }>(req);
  const mode = body?.mode === "initial" ? "initial" : "full";

  const summary = await withDB((db) => {
    const fresh = buildDemoDB(mode);
    db.works = fresh.works;
    db.versions = fresh.versions;
    db.sessions = fresh.sessions;
    db.proposals = fresh.proposals;
    return demoSummary(db);
  });

  return ok({ ...summary, mode, backup });
}
