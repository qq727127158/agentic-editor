"use client";

import { useEffect, useState } from "react";
import {
  clearClientLLM,
  getClientLLM,
  saveClientLLM,
  LLM_DEFAULTS,
  type ClientLLMConfig,
} from "@/lib/llm-client";

export function ModelSettings({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [provider, setProvider] = useState<ClientLLMConfig["provider"]>("deepseek");
  const [baseUrl, setBaseUrl] = useState<string>(LLM_DEFAULTS.deepseek.baseUrl);
  const [model, setModel] = useState<string>(LLM_DEFAULTS.deepseek.model);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  function sync() {
    const config = getClientLLM();
    setConfigured(!!config);
    if (config) {
      setProvider(config.provider);
      setBaseUrl(config.baseUrl);
      setModel(config.model);
      setApiKey(config.apiKey);
    }
  }

  useEffect(() => {
    sync();
    const handler = () => sync();
    window.addEventListener("ae-llm-changed", handler);
    return () => window.removeEventListener("ae-llm-changed", handler);
  }, []);

  function changeProvider(next: ClientLLMConfig["provider"]) {
    setProvider(next);
    setBaseUrl(LLM_DEFAULTS[next].baseUrl);
    setModel(LLM_DEFAULTS[next].model);
    setTestMsg(null);
  }

  async function test() {
    if (!apiKey.trim()) {
      setTestMsg("先填入 API Key");
      return;
    }
    setBusy(true);
    setTestMsg(null);
    try {
      const res = await fetch("/api/llm/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, baseUrl, model, apiKey: apiKey.trim() }),
      });
      const json = await res.json();
      setTestMsg(res.ok ? `连接成功：${json.provider} · ${json.model}` : `连接失败：${json.message}`);
    } catch (e) {
      setTestMsg(e instanceof Error ? e.message : "网络错误");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!apiKey.trim()) {
      setTestMsg("Key 不能为空");
      return;
    }
    saveClientLLM({ provider, apiKey: apiKey.trim(), baseUrl: baseUrl.trim(), model: model.trim() });
    setConfigured(true);
    setOpen(false);
  }

  function reset() {
    clearClientLLM();
    setConfigured(false);
    setApiKey("");
    setTestMsg(null);
  }

  return (
    <>
      <button className={compact ? "btn btn-ghost btn-tiny model-btn" : "btn btn-ghost model-btn"} onClick={() => { sync(); setOpen(true); }}>
        <span className={`llm-dot ${configured ? "is-ok" : ""}`} />
        {compact ? "模型" : configured ? "模型已配置" : "模型设置"}
      </button>

      {open && (
        <div className="model-mask" onClick={() => setOpen(false)}>
          <div className="model-card" onClick={(e) => e.stopPropagation()}>
            <header>
              <h3>模型设置</h3>
              <span className={`pill ${configured ? "pill-ok" : "pill-warn"}`}>
                {configured ? "已配置" : "未配置"}
              </span>
            </header>
            <p className="hint">
              Key 只保存在本浏览器的 localStorage，随请求转发给本机服务，不写入服务端文件。多人共用时各自填自己的 Key。
            </p>
            <div className="form-row">
              <label>服务商</label>
              <select value={provider} onChange={(e) => changeProvider(e.target.value as ClientLLMConfig["provider"])}>
                <option value="deepseek">DeepSeek</option>
                <option value="openai">OpenAI 兼容接口</option>
              </select>
            </div>
            <div className="form-row">
              <label>Base URL</label>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.deepseek.com" />
            </div>
            <div className="form-row">
              <label>模型</label>
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="deepseek-chat" />
            </div>
            <div className="form-row">
              <label>API Key</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                autoComplete="off"
              />
            </div>
            {testMsg && <p className="hint" style={{ color: testMsg.startsWith("连接成功") ? "#8ef0c3" : "#ffb3b3" }}>{testMsg}</p>}
            <div className="row">
              <button className="btn btn-ghost" onClick={test} disabled={busy}>
                {busy ? "测试中…" : "测试连接"}
              </button>
              <button className="btn btn-primary" onClick={save} disabled={busy}>
                保存
              </button>
              {configured && (
                <button className="btn btn-danger" onClick={reset} disabled={busy}>
                  清除
                </button>
              )}
              <button className="btn btn-ghost" onClick={() => setOpen(false)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
