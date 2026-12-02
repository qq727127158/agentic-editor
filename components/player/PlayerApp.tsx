"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import PageView from "@/components/PageView";
import type { Message, Session, Work } from "@/lib/types";
import { copyText } from "@/lib/clipboard";
import { llmHeaders } from "@/lib/llm-client";
import { ModelSettings } from "@/components/ModelSettings";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const HIT_STATUS: Record<string, { label: string; cls: string }> = {
  injected: { label: "已注入", cls: "hit-ok" },
  key_miss: { label: "关键词未命中", cls: "hit-miss" },
  flag_blocked: { label: "条件未满足", cls: "hit-block" },
  disabled: { label: "已停用", cls: "hit-off" },
};

export function ContextDrawer({ session, onClose }: { session: Session; onClose: () => void }) {
  const turns = [...session.turns].reverse();
  return (
    <div className="drawer-mask" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <h2>当轮实际上下文</h2>
            <p className="hint">每一轮发给模型的 system prompt、命中的世界书条目和估算 token 都记录在这里。</p>
          </div>
          <button className="btn btn-ghost" onClick={onClose}>
            关闭
          </button>
        </header>

        <div className="drawer-body">
          <div className="state-card">
            <strong>当前游玩状态</strong>
            <pre>{JSON.stringify(session.state, null, 2)}</pre>
          </div>

          {turns.length === 0 && <p className="hint">还没有对话轮次。先发一条消息试试。</p>}

          {turns.map((t) => (
            <article key={t.id} className="turn-card">
              <header>
                <strong>第 {t.index} 轮</strong>
                <span className="pill">{t.provider}</span>
                <span className="hint">≈ {t.approxPromptTokens} prompt tokens · 历史 {t.historyCount} 条</span>
              </header>
              <p className="turn-user">玩家：{t.userText}</p>

              <table className="hit-table">
                <thead>
                  <tr>
                    <th>世界书条目</th>
                    <th>结果</th>
                    <th>原因</th>
                  </tr>
                </thead>
                <tbody>
                  {t.hits.map((h) => {
                    const meta = HIT_STATUS[h.status] ?? { label: h.status, cls: "" };
                    return (
                      <tr key={h.entryId}>
                        <td>{h.title}</td>
                        <td>
                          <span className={`hit ${meta.cls}`}>{meta.label}</span>
                        </td>
                        <td className="hint">{h.reason}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <details>
                <summary>查看本轮 system prompt</summary>
                <pre className="prompt">{t.systemPrompt}</pre>
              </details>
            </article>
          ))}
        </div>
      </aside>
    </div>
  );
}

export function PlayerApp({ workId, versionId }: { workId: string; versionId: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [thread, setThread] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [sceneToast, setSceneToast] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);

  const start = useCallback(async () => {
    setError(null);
    setSession(null);
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workId, versionId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message ?? "无法开始试玩");
      return;
    }
    setSession(json.session as Session);
    setWork(json.work as Work);
    setThread((json.session as Session).messages);
    setTyping(false);
    setSending(false);
  }, [workId, versionId]);

  useEffect(() => {
    void start();
  }, [start]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 2600);
    return () => clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    if (!sceneToast) return;
    const timer = setTimeout(() => setSceneToast(null), 3200);
    return () => clearTimeout(timer);
  }, [sceneToast]);

  const page = useMemo(() => {
    if (!work || !session) return null;
    return work.pages.find((p) => p.id === session.state.currentPageId) ?? work.pages[0];
  }, [work, session]);

  async function send(text: string) {
    if (!session || sending) return;
    const prevLen = session.messages.length;
    const temp: Message = { id: `tmp_${Date.now()}`, role: "user", text, createdAt: new Date().toISOString() };

    // 乐观更新：自己的消息先上屏
    setThread((t) => [...t, temp]);
    setSending(true);
    setTyping(true);
    setError(null);

    try {
      const res = await fetch(`/api/sessions/${session.id}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", ...llmHeaders() },
        body: JSON.stringify({ text }),
      });
      const json = await res.json();
      if (!res.ok) {
        setThread((t) => t.filter((m) => m.id !== temp.id));
        setError(json.message ?? "发送失败");
        return;
      }
      const next = json.session as Session;
      const added: Message[] = next.messages.slice(prevLen);
      setSession(next);

      // 用服务端的真实消息替换本地临时消息
      if (added[0]) setThread((t) => [...t.filter((m) => m.id !== temp.id), added[0]]);
      setTyping(false);
      await sleep(320);

      // 一条一条“发”过来，中间穿插正在输入
      for (let i = 1; i < added.length; i++) {
        setTyping(true);
        await sleep(650 + Math.random() * 600);
        setTyping(false);
        setThread((t) => [...t, added[i]]);
        await sleep(220);
      }

      const injected = (json.turn?.hits ?? []).filter((h: { status: string }) => h.status === "injected");
      if (injected.length) setFlash(`命中世界书：${injected.map((h: { title: string }) => h.title).join("、")}`);
    } catch (e) {
      setThread((t) => t.filter((m) => m.id !== temp.id));
      setError(e instanceof Error ? e.message : "网络错误");
    } finally {
      setSending(false);
      setTyping(false);
    }
  }

  async function act(actionId: string) {
    if (!session || !work) return;
    const before = JSON.stringify(session.state);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/actions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ actionId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "动作执行失败");
        return;
      }
      const next = json.session as Session;
      setSession(next);
      const events: Message[] = json.result?.messages ?? [];
      if (events.length) {
        setThread((t) => [...t, ...events]);
        setSceneToast(events[events.length - 1].text);
      }
      const changed = Object.keys(next.state.flags).filter(
        (k) => next.state.flags[k] !== (JSON.parse(before) as Session["state"]).flags[k],
      );
      if (changed.length) setFlash(`状态已更新：${changed.map((f) => `${f}=true`).join("、")}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "网络错误");
    }
  }

  if (error && !session) {
    return (
      <div className="center-screen">
        <div className="card">
          <h1>无法试玩</h1>
          <p className="hint">{error}</p>
          <Link className="btn" href={`/editor/${workId}`}>
            回到编辑器
          </Link>
        </div>
      </div>
    );
  }

  if (!session || !work || !page) {
    return (
      <div className="center-screen">
        <p className="hint">正在载入版本…</p>
      </div>
    );
  }

  return (
    <div className="player-page">
      <header className="player-head">
        <Link href={`/editor/${workId}`} className="btn btn-ghost">
          ← 编辑器
        </Link>
        <div className="player-title">
          <strong>{work.title}</strong>
          <span className="pill">{session.versionLabel}</span>
        </div>
        <div className="spacer" />
        <ModelSettings compact />
        <button className="btn btn-ghost" onClick={() => void copyText(window.location.href)}>
          复制链接
        </button>
        <button className="btn btn-ghost" onClick={() => setDrawer(true)}>
          本轮上下文
        </button>
        <button className="btn btn-ghost" onClick={() => void start()}>
          重开
        </button>
      </header>

      <div className="player-body">
        <div className="phone-frame player-frame">
          <div className="phone-notch" />
          <PageView
            work={work}
            page={page}
            messages={thread}
            state={session.state}
            busy={typing || sending}
            onSend={send}
            onAction={(actionId) => void act(actionId)}
          />
          {sceneToast && <div className="phone-flash">{sceneToast}</div>}
        </div>
        <div className="player-side">
          <details className="state-card state-card-debug">
            <summary>调试：游玩状态</summary>
            <pre>{JSON.stringify(session.state, null, 2)}</pre>
          </details>
          {flash && <div className="flash">{flash}</div>}
          {error && <div className="alert alert-err">{error}</div>}
          <p className="hint">
            场景操作会写入会话状态；回到私信后，下一轮模型会带上历史、状态与命中的世界书条目。点「本轮上下文」可以核对。
          </p>
        </div>
      </div>

      {drawer && <ContextDrawer session={session} onClose={() => setDrawer(false)} />}
    </div>
  );
}
