import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Proposal, Session, Version, Work } from "./types";
import { createSeedWork } from "./seed";

export interface DB {
  works: Work[];
  versions: Version[];
  sessions: Session[];
  proposals: Proposal[];
}

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const globalLock = globalThis as unknown as { __aeLock?: Promise<unknown> };
const globalDb = globalThis as unknown as { __aeDb?: DB };

function lock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalLock.__aeLock ?? Promise.resolve();
  const next = prev.then(fn, fn);
  globalLock.__aeLock = next.catch(() => {});
  return next;
}

function buildSeedDB(): DB {
  const work = createSeedWork();
  const version: Version = {
    id: `ver_${randomUUID().slice(0, 8)}`,
    workId: work.id,
    label: "v1 · 初始版",
    revision: work.revision,
    createdAt: new Date().toISOString(),
    snapshot: structuredClone(work),
  };
  return { works: [work], versions: [version], sessions: [], proposals: [] };
}

async function readDB(): Promise<DB> {
  if (globalDb.__aeDb) return globalDb.__aeDb;
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const db = JSON.parse(raw) as DB;
    globalDb.__aeDb = db;
    return db;
  } catch {
    const db = buildSeedDB();
    await writeDB(db);
    globalDb.__aeDb = db;
    return db;
  }
}

async function writeDB(db: DB): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, DB_FILE);
}

/** 所有读写都串行化，避免 dev 模式下并发请求互相覆盖。 */
export async function withDB<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  return lock(async () => {
    const db = await readDB();
    const result = await fn(db);
    await writeDB(db);
    return result;
  });
}

export async function readOnlyDB<T>(fn: (db: DB) => T): Promise<T> {
  return withDB(fn);
}

export async function resetDB(): Promise<DB> {
  const db = buildSeedDB();
  await writeDB(db);
  globalDb.__aeDb = db;
  return db;
}

export function findWork(db: DB, id: string): Work | undefined {
  return db.works.find((w) => w.id === id);
}

export function versionsOf(db: DB, workId: string): Version[] {
  return db.versions
    .filter((v) => v.workId === workId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function sessionsOf(db: DB, workId: string): Session[] {
  return db.sessions.filter((s) => s.workId === workId);
}
