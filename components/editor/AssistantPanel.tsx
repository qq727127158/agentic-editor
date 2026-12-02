"use client";

import { useEffect, useState } from "react";
import type { Proposal } from "@/lib/types";
import { analyzeImpact, impactSummary } from "@/lib/impact";
import { getClientLLM, llmHeaders, type ClientLLMConfig } from "@/lib/llm-client";
import type { EditorData, Selection } from "./types";

const DEMOS: { label: string; text: string; engine?: "mock" }[] = [
  { label: "① 增加客厅", text: "在私信页增加一个可交互的客厅，并加一个从私信进入客厅的入口。" },
  { label: "② 按钮改热区", text: "把客厅里「把夜宵放下」的按钮移到桌面热区，复用同一个动作。" },
  { label: "③ 新增世界书", text: "新增一条世界书条目：只有玩家在客厅放下夜宵之后，聊到夜宵才会命中。" },
  { label: "④ 失败演示", text: "演示失败：把入口指向一个不存在的动作。", engine: "mock" },
  { label: "⑤ 换头像", text: "给林小满生成一个新头像，偏甜美一点。" },
];

const STATUS_LABEL: Record<Proposal["status"], string> = {
  pending: "待审阅",
  applied: "已应用",
  rejected: "已拒绝",
};

export function AssistantPanel({
  data,
  dirty,
  selection,
  onApplied,
  onRefresh,
  onToast,
  onProposalChange,
  onFocusPath,
}: {
  data: EditorData;
  dirty: boolean;
  selection: Selection;
  onApplied: (work: EditorData["work"], versions: EditorData["versions"], prevVersionId?: string) => void;
  onRefresh: () => Promise<void> | void;
  onToast: (msg: string, tone?: "ok" | "err") => void;
  onProposalChange: (proposal: Proposal | null) => void;
  onFocusPath: (path: string) => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState<"propose" | "apply" | null>(null);
  const [demoMode, setDemoMode] = useState(true);
  const [clientLLM, setClientLLM] = useState<ClientLLMConfig | null>(null);
  const engine: "auto" | "mock" = demoMode ? "mock" : "auto";

  useEffect(() => {
    const saved = window.localStorage.getItem("ae-demo-mode");
    if (saved !== null) setDemoMode(saved === "1");
  }, []);

  useEffect(() => {
    const sync = () => setClientLLM(getClientLLM());
    sync();
    window.addEventListener("ae-llm-changed", sync);
    return () => window.removeEventListener("ae-llm-changed", sync);
  }, []);

  function toggleDemo(next: boolean) {
    setDemoMode(next);
    window.localStorage.setItem("ae-demo-mode", next ? "1" : "0");
  }
  const [error, setError] = useState<string | null>(null);

  const focus =
    selection?.kind === "element"
      ? { pageId: selection.pageId, elementId: selection.elementId }
      : undefined;

  async function propose() {
    if (!instruction.trim()) {
      setError("先写一条修改指令");
      return;
    }
    if (dirty) {
      setError("有未保存的手动改动，请先点「保存」再让 AI 改动，避免基于旧草稿生成。");
      return;
    }
    setBusy("propose");
    setError(null);
    try {
      const res = await fetch(`/api/works/${data.work.id}/propose`, {
        method: "POST",
        headers: { "content-type": "application/json", ...llmHeaders() },
        body: JSON.stringify({ instruction, baseRevision: data.work.revision, focus, engine }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "生成失败");
        if (res.status === 409) await onRefresh();
        return;
      }
      const next = json.proposal as Proposal;
      setProposal(next);
      onProposalChange(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "网络错误");
    } finally {
      setBusy(null);
    }
  }

  async function apply() {
    if (!proposal) return;
    setBusy("apply");
    setError(null);
    try {
      const res = await fetch(`/api/works/${data.work.id}/apply`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ baseRevision: data.work.revision, proposalId: proposal.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setError(`${json.message}（旧版本仍然可以试玩）`);
          setProposal({ ...proposal, status: "rejected" });
          await onRefresh();
        } else if (res.status === 422) {
          setProposal({ ...proposal, issues: json.issues ?? [] });
          setError(json.message ?? "改动无法应用");
        } else {
          setError(json.message ?? "应用失败");
        }
        return;
      }
      const prev = data.versions.filter((v) => v.revision === data.work.revision).at(-1)?.id;
      onApplied(json.work, json.versions, prev);
      setProposal(null);
      onProposalChange(null);
      setInstruction("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "网络错误");
    } finally {
      setBusy(null);
    }
  }

  const history = data.proposals;
  const impact = proposal ? analyzeImpact(data.work, proposal.operations) : null;

  return (
    <section className="panel assistant">
      <header className="panel-head">
        <h2>AI 编辑助手</h2>
        <span className={`pill ${clientLLM || data.llm.configured ? "pill-ok" : "pill-warn"}`}>
          {clientLLM
            ? `${clientLLM.provider} · ${clientLLM.model}`
            : data.llm.configured
              ? `${data.llm.provider} · ${data.llm.model}`
              : "离线演示引擎"}
        </span>
      </header>

      <div className="panel-body">
        <textarea
          className="assistant-input"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="例如：在私信页加一个客厅入口，点进去能放下夜宵，回私信能看到结果。"
          rows={3}
        />
        {!clientLLM && !data.llm.configured && (
          <div className="alert alert-warn">
            还没配置模型 Key：点右上角「模型」填入；不配置也能用下方演示脚本和离线回复。
          </div>
        )}
        <div className="demo-bar">
          <label className="demo-switch">
            <input type="checkbox" checked={demoMode} onChange={(e) => toggleDemo(e.target.checked)} />
            <span>演示模式</span>
          </label>
          <span className="hint">
            {demoMode ? "固定三步脚本，保证可复现" : "真实模型，结果不固定，适合自由创作"}
          </span>
        </div>
        {demoMode && clientLLM && (
          <p className="hint">已配置模型，但演示模式下 AI 编辑仍走固定脚本；关掉「演示模式」即可自由改稿。</p>
        )}
        {demoMode && data.work.revision > 1 && (
          <div className="alert alert-warn">
            当前草稿是 v{data.work.revision}。想从 v1 重看 AI 改稿，回首页点「从 v1 开始演示」。
          </div>
        )}
        <div className="chips">
          {DEMOS.map((d) => (
            <button
              key={d.label}
              type="button"
              className="chip"
              onClick={() => {
                setInstruction(d.text);
                if (d.engine) toggleDemo(true);
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="row">
          <button className="btn btn-primary" onClick={propose} disabled={busy !== null}>
            {busy === "propose" ? "生成中…" : "生成改动提案"}
          </button>
          <button className="btn btn-ghost" onClick={onRefresh} disabled={busy !== null}>
            刷新
          </button>
        </div>
        {focus && <p className="hint">已附加聚焦对象：{focus.elementId ?? focus.pageId}</p>}
        {error && <div className="alert alert-err">{error}</div>}

        {proposal && (
          <div className={`proposal ${proposal.issues.length ? "proposal-bad" : ""}`}>
            <div className="proposal-head">
              <strong>改动提案</strong>
              <span className={`pill ${proposal.issues.length ? "pill-err" : "pill-ok"}`}>
                {proposal.issues.length ? `${proposal.issues.length} 个校验问题` : `${proposal.changes.length} 项改动`}
              </span>
            </div>
            <p className="proposal-rationale">{proposal.rationale}</p>
            {impact && <p className="impact-line">影响范围：{impactSummary(impact)}</p>}
            <ul className="change-list">
              {proposal.changes.map((c, i) => (
                <li key={i}>
                  <button type="button" className={`change change-${c.kind}`} onClick={() => onFocusPath(c.path)}>
                    <span className="change-kind">{c.kind === "add" ? "新增" : c.kind === "remove" ? "删除" : "更新"}</span>
                    <span>{c.summary}</span>
                  </button>
                </li>
              ))}
            </ul>
            {proposal.issues.length > 0 && (
              <ul className="issue-list">
                {proposal.issues.map((it, i) => (
                  <li key={i}>
                    <code>{it.path}</code> {it.message}
                  </li>
                ))}
              </ul>
            )}
            <div className="row">
              <button className="btn btn-primary" onClick={apply} disabled={busy !== null || proposal.issues.length > 0}>
                {busy === "apply" ? "应用中…" : "应用到草稿"}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  onProposalChange(null);
                  setProposal({ ...proposal, status: "rejected" });
                }}
                disabled={busy !== null}
              >
                放弃
              </button>
            </div>
          </div>
        )}

        <div className="history">
          <h3>提案历史</h3>
          {history.length === 0 && <p className="hint">还没有提案。用上面的示例指令试试。</p>}
          {history.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`history-item ${proposal?.id === p.id ? "is-active" : ""}`}
              onClick={() => {
                setProposal(p);
                onProposalChange(p);
              }}
            >
              <span className={`dot dot-${p.status}`} />
              <span className="history-text">{p.instruction}</span>
              <span className="history-status">{STATUS_LABEL[p.status]}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
