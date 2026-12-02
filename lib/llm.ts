export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMConfig {
  provider: "deepseek" | "openai";
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface LLMResult {
  text: string;
  provider: string;
  model: string;
}

const DEFAULTS = {
  deepseek: { baseUrl: "https://api.deepseek.com", model: "deepseek-chat" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
} as const;

/** 服务端环境变量兜底（本地开发可选）；正式使用由浏览器传入自己的 Key。 */
export function envLLMConfig(): LLMConfig | null {
  if (process.env.DEEPSEEK_API_KEY)
    return {
      provider: "deepseek",
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseUrl: process.env.DEEPSEEK_BASE_URL || DEFAULTS.deepseek.baseUrl,
      model: process.env.LLM_MODEL || DEFAULTS.deepseek.model,
    };
  if (process.env.OPENAI_API_KEY)
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL || DEFAULTS.openai.baseUrl,
      model: process.env.LLM_MODEL || DEFAULTS.openai.model,
    };
  return null;
}

export function resolveLLM(override?: Partial<LLMConfig> | null): LLMConfig | null {
  if (override?.apiKey) {
    const provider = override.provider === "openai" ? "openai" : "deepseek";
    return {
      provider,
      apiKey: override.apiKey,
      baseUrl: override.baseUrl?.trim() || DEFAULTS[provider].baseUrl,
      model: override.model?.trim() || DEFAULTS[provider].model,
    };
  }
  return envLLMConfig();
}

export function llmConfigured(cfg?: Partial<LLMConfig> | null): boolean {
  return !!resolveLLM(cfg);
}

export function llmInfo(cfg?: Partial<LLMConfig> | null): { provider: string; model: string; baseUrl: string } {
  const resolved = resolveLLM(cfg);
  if (!resolved) return { provider: "mock", model: "mock-engine", baseUrl: "" };
  return { provider: resolved.provider, model: resolved.model, baseUrl: resolved.baseUrl };
}

/** 统一调用 OpenAI 兼容接口；失败时抛出带可读信息的错误，由上层决定是否降级。 */
export async function completeLLM(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number; timeoutMs?: number } = {},
  cfg?: Partial<LLMConfig> | null,
): Promise<LLMResult> {
  const info = resolveLLM(cfg);
  if (!info) throw new Error("未配置模型 Key，请在右上角「模型设置」里填入");

  const url = `${info.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const body: Record<string, unknown> = {
    model: info.model,
    messages,
    temperature: opts.temperature ?? 0.4,
    stream: false,
  };
  if (opts.json) body.response_format = { type: "json_object" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 90_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${info.apiKey}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`模型接口 ${res.status}: ${detail.slice(0, 300)}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
    };
    const choice = data.choices?.[0];
    const text = choice?.message?.content ?? "";
    if (!text.trim()) throw new Error("模型返回空内容");
    if (choice?.finish_reason === "length") throw new Error("模型输出被截断（finish_reason=length），请缩小改动范围");
    return { text, provider: info.provider, model: info.model };
  } finally {
    clearTimeout(timer);
  }
}

/** 从可能带 markdown 围栏的文本里抠出 JSON 对象。 */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fallthrough */
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* fallthrough */
    }
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      /* fallthrough */
    }
  }
  throw new Error(`模型没有返回合法 JSON：${trimmed.slice(0, 220).replace(/\s+/g, " ")}`);
}
