import type { LLMConfig } from "./llm";

/** 浏览器通过请求头带上自己的 Key，服务端不落盘。 */
export function llmConfigFromRequest(req: Request): Partial<LLMConfig> | null {
  const apiKey = req.headers.get("x-llm-key")?.trim();
  if (!apiKey) return null;
  const provider = req.headers.get("x-llm-provider") === "openai" ? "openai" : "deepseek";
  return {
    provider,
    apiKey,
    baseUrl: req.headers.get("x-llm-base")?.trim() || undefined,
    model: req.headers.get("x-llm-model")?.trim() || undefined,
  };
}
