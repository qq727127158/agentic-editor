export interface ClientLLMConfig {
  provider: "deepseek" | "openai";
  apiKey: string;
  baseUrl: string;
  model: string;
}

const STORAGE_KEY = "ae-llm-config";
export const LLM_DEFAULTS = {
  deepseek: { baseUrl: "https://api.deepseek.com", model: "deepseek-chat" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
} as const;

export function getClientLLM(): ClientLLMConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ClientLLMConfig>;
    if (!parsed.apiKey) return null;
    const provider = parsed.provider === "openai" ? "openai" : "deepseek";
    return {
      provider,
      apiKey: parsed.apiKey,
      baseUrl: parsed.baseUrl?.trim() || LLM_DEFAULTS[provider].baseUrl,
      model: parsed.model?.trim() || LLM_DEFAULTS[provider].model,
    };
  } catch {
    return null;
  }
}

export function saveClientLLM(config: ClientLLMConfig): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  window.dispatchEvent(new Event("ae-llm-changed"));
}

export function clearClientLLM(): void {
  window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event("ae-llm-changed"));
}

/** 把浏览器里的 Key 随请求发给本机服务；服务端不落盘。 */
export function llmHeaders(): Record<string, string> {
  const config = getClientLLM();
  if (!config) return {};
  return {
    "x-llm-key": config.apiKey,
    "x-llm-provider": config.provider,
    "x-llm-base": config.baseUrl,
    "x-llm-model": config.model,
  };
}
