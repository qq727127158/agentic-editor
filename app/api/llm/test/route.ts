import { completeLLM, type LLMConfig } from "@/lib/llm";
import { errorMessage, fail, ok, readBody } from "@/lib/api";

interface Body {
  provider?: "deepseek" | "openai";
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export async function POST(req: Request) {
  const body = await readBody<Body>(req);
  if (!body?.apiKey?.trim()) return fail(400, "key_required", "请先填入 API Key");
  const config: Partial<LLMConfig> = {
    provider: body.provider === "openai" ? "openai" : "deepseek",
    apiKey: body.apiKey.trim(),
    baseUrl: body.baseUrl?.trim(),
    model: body.model?.trim(),
  };
  try {
    const res = await completeLLM([{ role: "user", content: "只回复 ok" }], { timeoutMs: 20000 }, config);
    return ok({ ok: true, provider: res.provider, model: res.model, reply: res.text.slice(0, 40) });
  } catch (e) {
    return fail(400, "llm_error", errorMessage(e));
  }
}
