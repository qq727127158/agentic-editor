import { withDB } from "@/lib/store";
import { errorMessage, fail, ok, readBody } from "@/lib/api";
import { message, runChatTurn } from "@/lib/runtime";
import { llmConfigFromRequest } from "@/lib/llm-request";
import type { Session, TurnRecord } from "@/lib/types";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await readBody<{ text?: string }>(req);
  const text = body?.text?.trim();
  if (!text) return fail(400, "text_required", "消息不能为空");

  const result = await withDB(async (db) => {
    const session = db.sessions.find((s) => s.id === id);
    if (!session) return { kind: "missing" as const };
    const version = db.versions.find((v) => v.id === session.versionId);
    if (!version) return { kind: "version_missing" as const };

    const temp = structuredClone(session) as Session;
    let turn;
    try {
      turn = await runChatTurn(version.snapshot, temp, text, llmConfigFromRequest(req));
    } catch (e) {
      return { kind: "llm_error" as const, message: errorMessage(e) };
    }

    session.messages.push(message("user", text), ...turn.replies.map((r) => message("character", r)));
    const record: TurnRecord = {
      id: `turn_${session.turns.length + 1}_${Date.now().toString(36)}`,
      index: session.turns.length + 1,
      createdAt: new Date().toISOString(),
      provider: turn.provider,
      model: turn.model,
      userText: text,
      systemPrompt: turn.systemPrompt,
      historyCount: Math.min(session.messages.length - 2, 10),
      hits: turn.hits,
      approxPromptTokens: turn.promptTokens,
      injectedEntryIds: turn.hits.filter((h) => h.status === "injected").map((h) => h.entryId),
    };
    session.turns.push(record);
    session.updatedAt = new Date().toISOString();
    return { kind: "ok" as const, session, turn: record, reply: turn.reply };
  });

  if (result.kind === "missing") return fail(404, "not_found", "会话不存在");
  if (result.kind === "version_missing") return fail(404, "version_missing", "会话对应的版本已不存在");
  if (result.kind === "llm_error") return fail(502, "llm_error", `模型调用失败：${result.message}`);
  return ok(result);
}
