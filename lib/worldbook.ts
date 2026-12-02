import type { SessionState, Work, WorldEntry, WorldHit } from "./types";

/**
 * 世界书命中判定：
 * 1. 条目启用；
 * 2. 本轮用户输入包含任一关键词；
 * 3. requireFlags 全部满足，且 excludeFlags 全部不满足。
 * 无论是否命中都返回原因，供「当轮上下文」面板展示。
 */
export function matchWorldBook(entries: WorldEntry[], userText: string, flags: Record<string, boolean>): WorldHit[] {
  return entries.map((entry) => {
    if (!entry.enabled) {
      return {
        entryId: entry.id,
        title: entry.title,
        status: "disabled" as const,
        matchedKeys: [],
        reason: "条目已停用",
      };
    }
    const matchedKeys = entry.keys.filter((k) => k && userText.includes(k));
    if (matchedKeys.length === 0) {
      return {
        entryId: entry.id,
        title: entry.title,
        status: "key_miss" as const,
        matchedKeys: [],
        reason: `本轮输入未包含关键词（${entry.keys.join(" / ")}）`,
      };
    }
    const missing = entry.requireFlags.filter((f) => !flags[f]);
    if (missing.length) {
      return {
        entryId: entry.id,
        title: entry.title,
        status: "flag_blocked" as const,
        matchedKeys,
        reason: `命中「${matchedKeys.join("、")}」，但缺少前置条件 ${missing.map((f) => `flag:${f}`).join("、")}`,
      };
    }
    const blocked = entry.excludeFlags.filter((f) => flags[f]);
    if (blocked.length) {
      return {
        entryId: entry.id,
        title: entry.title,
        status: "flag_blocked" as const,
        matchedKeys,
        reason: `命中「${matchedKeys.join("、")}」，但被排除条件 ${blocked.map((f) => `flag:${f}`).join("、")} 阻止`,
      };
    }
    return {
      entryId: entry.id,
      title: entry.title,
      status: "injected" as const,
      matchedKeys,
      reason: `命中关键词「${matchedKeys.join("、")}」`,
    };
  });
}

export function injectedHits(hits: WorldHit[]): WorldHit[] {
  return hits.filter((h) => h.status === "injected");
}

export function describeState(state: SessionState): string {
  const flags = Object.entries(state.flags)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const vars = Object.entries(state.vars).map(([k, v]) => `${k}=${v}`);
  const parts = [
    flags.length ? `已发生：${flags.join("、")}` : "还没有特别的事发生",
    vars.length ? `数值：${vars.join("、")}` : "",
    state.items.length ? `持有：${state.items.join("、")}` : "",
  ].filter(Boolean);
  return parts.join("；");
}

/** 运行时实际发给模型的 system prompt，会原样保存到 TurnRecord 里供核实。 */
export function buildSystemPrompt(
  work: Pick<Work, "title" | "character" | "worldBook">,
  state: SessionState,
  pageName: string,
  hits: WorldHit[],
): string {
  const injected = hits.filter((h) => h.status === "injected");
  const lines = [
    `你在互动作品《${work.title}》里扮演「${work.character.name}」，和玩家用私信聊天。`,
    `人设：${work.character.persona}`,
    `说话方式：${work.character.speakingStyle}`,
    `当前场景：${pageName}`,
    `玩家状态：${describeState(state)}`,
  ];
  if (injected.length) {
    lines.push("以下是本轮命中的世界书设定，必须遵守，但不要直接复述设定原文：");
    for (const h of injected) {
      const entry = work.worldBook.find((w) => w.id === h.entryId);
      lines.push(`- 【${h.title}】${entry?.content ?? ""}`);
    }
  }
  lines.push(
    "要求：像真人发微信。每次回 1-3 条短消息，每条不超过 20 字，用换行分隔每条；不要旁白，不要解释设定，不要括号动作描写，不要一次发一大段。",
  );
  return lines.join("\n");
}
