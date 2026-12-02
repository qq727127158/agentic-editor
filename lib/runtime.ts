import { randomUUID } from "node:crypto";
import { completeLLM, llmConfigured, llmInfo, type ChatMessage, type LLMConfig } from "./llm";
import { mockReply } from "./mock";
import { buildSystemPrompt, injectedHits, matchWorldBook } from "./worldbook";
import type { Message, Session, SessionState, StoryAction, Work, WorldHit } from "./types";

let counter = 0;
export function newId(prefix: string): string {
  counter = (counter + 1) % 10000;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}

export function message(role: Message["role"], text: string): Message {
  return { id: `msg_${randomUUID().slice(0, 8)}`, role, text, createdAt: new Date().toISOString() };
}

export function initialSessionState(work: Work): SessionState {
  return { flags: {}, vars: {}, items: [], currentPageId: work.settings.startPageId };
}

export function currentPageName(work: Work, state: SessionState): string {
  return work.pages.find((p) => p.id === state.currentPageId)?.name ?? "未知场景";
}

export function approxTokens(text: string): number {
  // 中文约 1.6 字/token，英文约 4 字符/token，这里取折中估算，仅用于面板展示
  return Math.ceil(text.length / 1.7);
}

export interface ChatTurnResult {
  reply: string;
  replies: string[];
  hits: WorldHit[];
  systemPrompt: string;
  provider: string;
  model: string;
  promptTokens: number;
}

/** 一次对话轮：判定世界书命中 → 拼 system prompt → 调模型。 */
export async function runChatTurn(
  work: Work,
  session: Session,
  userText: string,
  llm?: Partial<LLMConfig> | null,
): Promise<ChatTurnResult> {
  const hits = matchWorldBook(work.worldBook, userText, session.state.flags);
  const pageName = currentPageName(work, session.state);
  const systemPrompt = buildSystemPrompt(work, session.state, pageName, hits);

  const history = session.messages.slice(-10).map((m) => ({
    role: (m.role === "user" ? "user" : "assistant") as "user" | "assistant",
    content: m.role === "system" ? `（场景事件：${m.text}）` : m.text,
  }));

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: userText },
  ];
  const promptText = messages.map((m) => m.content).join("\n");

  if (!llmConfigured(llm)) {
    const raw = mockReply(work, userText, hits, session.state, session.messages, session.turns.length + session.messages.length);
    const replies = splitReply(raw);
    return {
      reply: replies.join("\n"),
      replies,
      hits,
      systemPrompt,
      provider: "mock",
      model: "mock-engine",
      promptTokens: approxTokens(promptText),
    };
  }

  const res = await completeLLM(messages, { temperature: 0.85 }, llm);
  const replies = splitReply(res.text);
  return {
    reply: replies.join("\n"),
    replies,
    hits,
    systemPrompt,
    provider: res.provider,
    model: res.model,
    promptTokens: approxTokens(promptText),
  };
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  messages: Message[];
  state: SessionState;
  pageChanged: boolean;
}

/** 场景动作：按 effects 顺序修改会话状态，并把产生的事件写进消息流。 */
export function runAction(work: Work, session: Session, actionId: string): ActionResult {
  const action = work.actions.find((a) => a.id === actionId);
  const produced: Message[] = [];
  if (!action) {
    return { ok: false, error: `动作 ${actionId} 不存在`, messages: [], state: session.state, pageChanged: false };
  }
  let pageChanged = false;
  for (const effect of action.effects) {
    switch (effect.type) {
      case "setFlag":
        session.state.flags[effect.flag] = effect.value;
        break;
      case "setVar":
        session.state.vars[effect.key] = effect.value;
        break;
      case "addItem":
        if (!session.state.items.includes(effect.item)) session.state.items.push(effect.item);
        break;
      case "navigate":
        if (!work.pages.some((p) => p.id === effect.pageId)) {
          return {
            ok: false,
            error: `动作「${action.name}」跳转到不存在的页面 ${effect.pageId}`,
            messages: produced,
            state: session.state,
            pageChanged,
          };
        }
        if (session.state.currentPageId !== effect.pageId) pageChanged = true;
        session.state.currentPageId = effect.pageId;
        break;
      case "addMessage": {
        const msg = message(effect.from, effect.text);
        produced.push(msg);
        break;
      }
    }
  }
  session.messages.push(...produced);
  return { ok: true, messages: produced, state: session.state, pageChanged };
}

export function availableActions(work: Work, pageId: string): StoryAction[] {
  const page = work.pages.find((p) => p.id === pageId);
  if (!page) return [];
  const ids = new Set(page.elements.map((e) => e.props?.actionId).filter(Boolean) as string[]);
  return work.actions.filter((a) => ids.has(a.id));
}

export function hitSummary(hits: WorldHit[]): string {
  const injected = injectedHits(hits);
  return injected.length ? `注入 ${injected.length} 条：${injected.map((h) => h.title).join("、")}` : "未注入世界书";
}


/**
 * 真人不会一次发一大段。
 * 优先按模型给的换行拆；只有一句但太长时，按句号拆成 2 条，最多 3 条。
 */
export function splitReply(text: string): string[] {
  const cleaned = text.replace(/\r/g, "").trim();
  if (!cleaned) return ["……"];
  let parts = cleaned
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 1 && parts[0].length > 14) {
    const sentences = parts[0].split(/(?<=[。！？!?…~])/).map((s) => s.trim()).filter(Boolean);
    if (sentences.length > 1) parts = sentences;
  }
  if (parts.length > 3) parts = [...parts.slice(0, 2), parts.slice(2).join("")];

  return parts.slice(0, 3).map((p) => {
    // 发微信很少带句号，去掉更像真人
    let out = p.replace(/。$/, "").trim();
    if (out.length > 60) out = `${out.slice(0, 60)}…`;
    return out || p;
  });
}
