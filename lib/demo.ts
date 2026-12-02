import { randomUUID } from "node:crypto";
import type { DB } from "./store";
import { createSeedWork, newVersionLabel } from "./seed";
import { mockPropose } from "./mock";
import { applyPatch } from "./patch";
import type { Version, Work } from "./types";

export const DEMO_STEPS = [
  "在私信页增加一个可交互的客厅，并加一个从私信进入客厅的入口。",
  "把客厅里「把夜宵放下」的按钮移到桌面热区，复用同一个动作。",
  "新增一条世界书条目：只有玩家在客厅放下夜宵之后，聊到夜宵才会命中。",
];

function snapshot(work: Work, label: string): Version {
  return {
    id: `ver_${randomUUID().slice(0, 8)}`,
    workId: work.id,
    label,
    revision: work.revision,
    createdAt: new Date().toISOString(),
    snapshot: structuredClone(work),
  };
}

/**
 * 生成干净的演示数据：v1 初始版 + 三步脚本改动（v2/v3/v4）。
 * 用离线脚本引擎，保证每次重置后版本、页面、动作完全一致。
 */
export function buildDemoDB(mode: "initial" | "full" = "full"): DB {
  const work = createSeedWork();
  work.revision = 1;
  work.updatedAt = new Date().toISOString();
  const versions: Version[] = [snapshot(work, "v1 · 初始版")];
  if (mode === "initial") return { works: [work], versions, sessions: [], proposals: [] };

  for (const instruction of DEMO_STEPS) {
    const proposal = mockPropose(work, instruction);
    if (proposal.operations.length === 0) throw new Error(`演示步骤没有产出改动：${instruction}`);
    const applied = applyPatch(work, proposal.operations);
    if (applied.issues.length) throw new Error(applied.issues.map((i) => i.message).join("; "));
    Object.assign(work, applied.work);
    work.revision += 1;
    work.updatedAt = new Date().toISOString();
    versions.push(snapshot(work, newVersionLabel(work.revision, instruction)));
  }

  return { works: [work], versions, sessions: [], proposals: [] };
}

export function demoSummary(db: DB) {
  const work = db.works[0];
  return {
    workId: work?.id ?? null,
    revision: work?.revision ?? 0,
    versions: db.versions.map((v) => ({ id: v.id, label: v.label })),
  };
}
