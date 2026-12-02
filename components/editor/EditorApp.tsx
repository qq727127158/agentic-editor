"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageView from "@/components/PageView";
import { diffToOps } from "@/lib/diff";
import type { Character, ElementType, Effect, Proposal, StoryAction, StoryElement, StoryPage, Work, WorldEntry } from "@/lib/types";
import { analyzeImpact } from "@/lib/impact";
import { copyText } from "@/lib/clipboard";
import { ModelSettings } from "@/components/ModelSettings";
import { AssistantPanel } from "./AssistantPanel";
import { Inspector } from "./Inspector";
import { LeftRail, type LeftTab } from "./LeftRail";
import type { EditorData, Selection } from "./types";

export function EditorApp({ workId }: { workId: string }) {
  const [data, setData] = useState<EditorData | null>(null);
  const [draft, setDraft] = useState<Work | null>(null);
  const [tab, setTab] = useState<LeftTab>("pages");
  const [activePageId, setActivePageId] = useState("");
  const [sel, setSel] = useState<Selection>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: "ok" | "err"; undoVersionId?: string } | null>(null);
  const [activeProposal, setActiveProposal] = useState<Proposal | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [playVersion, setPlayVersion] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((msg: string, tone: "ok" | "err" = "ok", undoVersionId?: string) => {
    setToast({ msg, tone, undoVersionId });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), undoVersionId ? 9000 : 4200);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/works/${workId}`, { cache: "no-store" });
      if (!res.ok) {
        setLoadError((await res.json()).message ?? "加载失败");
        return;
      }
      const json = (await res.json()) as EditorData;
      setData(json);
      setDraft(structuredClone(json.work));

      const params = new URLSearchParams(window.location.search);
      const pageParam = params.get("page");
      const entryParam = params.get("entry");
      setActivePageId((prev) => {
        if (pageParam && json.work.pages.some((p) => p.id === pageParam)) return pageParam;
        return json.work.pages.some((p) => p.id === prev) ? prev : json.work.settings.startPageId;
      });
      if (entryParam && json.work.worldBook.some((w) => w.id === entryParam)) {
        setTab("worldbook");
        setSel({ kind: "entry", entryId: entryParam });
      }
      setPlayVersion(
        json.versions.filter((v) => v.revision === json.work.revision).at(-1)?.id ?? json.versions.at(-1)?.id ?? "",
      );
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "网络错误");
    }
  }, [workId]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => {
    if (!data || !draft) return false;
    return diffToOps(data.work, draft).length > 0;
  }, [data, draft]);

  const page = draft?.pages.find((p) => p.id === activePageId) ?? draft?.pages[0];

  const impact = useMemo(
    () => (activeProposal && draft ? analyzeImpact(draft, activeProposal.operations) : null),
    [activeProposal, draft],
  );

  const ghostElements = useMemo(() => {
    if (!activeProposal) return [] as { pageId: string; element: StoryElement }[];
    const out: { pageId: string; element: StoryElement }[] = [];
    for (const op of activeProposal.operations) {
      if (op.op !== "add") continue;
      const m = String(op.path).match(/^pages\/([^/]+)\/elements$/);
      if (!m || !op.value || typeof op.value !== "object") continue;
      const el = op.value as unknown as StoryElement;
      if (el && el.id && el.rect) out.push({ pageId: m[1], element: el });
    }
    return out;
  }, [activeProposal]);

  // 提案涉及其它页面时，自动切过去，让作者看到被改的元素
  useEffect(() => {
    if (!impact || !activeProposal) return;
    const pages = new Set(impact.elements.map((e) => e.pageId));
    if (pages.size && !pages.has(activePageId) && draft?.pages.some((p) => pages.has(p.id))) {
      setActivePageId([...pages][0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProposal?.id]);

  function mutate(fn: (w: Work) => void) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  }

  const updateElement = (
    pageId: string,
    elementId: string,
    patch: Partial<StoryElement>,
    props?: Record<string, unknown>,
  ) => {
    mutate((w) => {
      const p = w.pages.find((x) => x.id === pageId);
      const el = p?.elements.find((x) => x.id === elementId);
      if (!el) return;
      Object.assign(el, patch);
      if (props) el.props = { ...el.props, ...props };
    });
  };

  const updateEntry = (entryId: string, patch: Partial<WorldEntry>) => {
    mutate((w) => {
      const entry = w.worldBook.find((x) => x.id === entryId);
      if (entry) Object.assign(entry, patch);
    });
  };

  const addEntry = () => {
    const id = `wb_${Date.now().toString(36)}`;
    const entry: WorldEntry = {
      id,
      title: "新的世界书条目",
      keys: ["关键词"],
      content: "在这里写一条只有满足条件时才会进入模型上下文的世界观设定。",
      enabled: true,
      requireFlags: [],
      excludeFlags: [],
      priority: 50,
    };
    mutate((w) => {
      w.worldBook.push(entry);
    });
    setTab("worldbook");
    setSel({ kind: "entry", entryId: id });
  };

  const deleteEntry = (entryId: string) => {
    mutate((w) => {
      w.worldBook = w.worldBook.filter((x) => x.id !== entryId);
    });
    if (sel?.kind === "entry" && sel.entryId === entryId) setSel(null);
  };

  function addElement(type: ElementType) {
    if (!page || !draft) return;
    const ts = Date.now().toString(36);
    const id = `el_${ts}${Math.floor(Math.random() * 90 + 10)}`;
    const presets: Record<string, { name: string; props: StoryElement["props"] }> = {
      button: { name: "按钮", props: { label: "按钮", tone: "primary", actionId: "" } },
      hotspot: { name: "热区", props: { label: "可点区域", hint: "点一下" } },
      text: { name: "文字", props: { text: "文字", tone: "object", fontSize: 13 } },
      image: { name: "背景", props: { tone: "stage" } },
      nav: { name: "返回", props: { label: "← 返回", actionId: "act_back_chat", tone: "ghost" } },
    };
    const preset = presets[type] ?? presets.text;
    const count = page.elements.length;
    const el: StoryElement = {
      id,
      type,
      name: preset.name,
      rect: { x: 20 + (count % 4) * 6, y: 44 + (count % 3) * 8, w: type === "image" ? 60 : 40, h: type === "image" ? 30 : 8 },
      props: { ...preset.props },
    };
    mutate((w) => {
      const p = w.pages.find((x) => x.id === page.id);
      p?.elements.push(el);
    });
    setSel({ kind: "element", pageId: page.id, elementId: id });
  }

  function duplicateElement(pageId: string, elementId: string) {
    if (!draft) return;
    const source = draft.pages.find((p) => p.id === pageId)?.elements.find((e) => e.id === elementId);
    if (!source) return;
    const copy: StoryElement = structuredClone(source);
    copy.id = `el_${Date.now().toString(36)}${Math.floor(Math.random() * 90 + 10)}`;
    copy.name = `${source.name} 副本`;
    copy.rect = {
      ...source.rect,
      x: Math.min(source.rect.x + 4, 100 - source.rect.w),
      y: Math.min(source.rect.y + 4, 100 - source.rect.h),
    };
    mutate((w) => {
      w.pages.find((p) => p.id === pageId)?.elements.push(copy);
    });
    setSel({ kind: "element", pageId, elementId: copy.id });
  }

  function handleDropAction(actionId: string, point: { x: number; y: number }, targetElementId?: string) {
    if (!page || !draft) return;
    const action = draft.actions.find((a) => a.id === actionId);
    if (targetElementId) {
      const el = page.elements.find((e) => e.id === targetElementId);
      if (el && (el.type === "button" || el.type === "hotspot" || el.type === "nav")) {
        updateElement(page.id, el.id, {}, { actionId });
        notify(`已绑定动作「${action?.name ?? actionId}」`, "ok");
        return;
      }
    }
    const id = `el_${Date.now().toString(36)}${Math.floor(Math.random() * 90 + 10)}`;
    const el: StoryElement = {
      id,
      type: "button",
      name: action?.name ?? "按钮",
      rect: {
        x: Math.max(0, Math.min(point.x - 20, 60)),
        y: Math.max(0, Math.min(point.y - 4, 92)),
        w: 40,
        h: 8,
      },
      props: { label: action?.name ?? "按钮", actionId, tone: "primary" },
    };
    mutate((w) => {
      w.pages.find((p) => p.id === page.id)?.elements.push(el);
    });
    setSel({ kind: "element", pageId: page.id, elementId: id });
    notify(`已创建绑定「${action?.name ?? actionId}」的按钮`, "ok");
  }

  function deleteElement(pageId: string, elementId: string) {
    mutate((w) => {
      const p = w.pages.find((x) => x.id === pageId);
      if (p) p.elements = p.elements.filter((e) => e.id !== elementId);
    });
    if (sel?.kind === "element" && sel.elementId === elementId) setSel(null);
  }

  function updateCharacter(patch: Partial<Character>) {
    mutate((w) => {
      Object.assign(w.character, patch);
    });
  }

  function updateOpening(patch: Partial<Work["opening"]>) {
    mutate((w) => {
      Object.assign(w.opening, patch);
    });
  }

  function addAction() {
    const ts = Date.now().toString(36);
    const id = `act_${ts}`;
    mutate((w) => {
      w.actions.push({
        id,
        name: "新动作",
        description: "",
        effects: [{ type: "addMessage", from: "system", text: "发生了一件事。" }],
      });
    });
    setTab("actions");
    setSel({ kind: "action", actionId: id });
  }

  function updateAction(actionId: string, patch: Partial<StoryAction>) {
    mutate((w) => {
      const a = w.actions.find((x) => x.id === actionId);
      if (a) Object.assign(a, patch);
    });
  }

  function deleteAction(actionId: string) {
    mutate((w) => {
      w.actions = w.actions.filter((a) => a.id !== actionId);
    });
    if (sel?.kind === "action" && sel.actionId === actionId) setSel(null);
  }

  function updatePage(pageId: string, patch: Partial<StoryPage>) {
    mutate((w) => {
      const p = w.pages.find((x) => x.id === pageId);
      if (p) Object.assign(p, patch);
    });
  }

  function addPage() {
    if (!page || !draft) return;
    const ts = Date.now().toString(36);
    const pageId = `page_${ts}`;
    const actionId = `act_go_${ts}`;
    const sceneNo = draft.pages.filter((p) => p.kind === "scene").length + 1;
    const page_chat_id = draft.pages.find((p) => p.kind === "chat")?.id ?? draft.settings.startPageId;
    const name = `新场景 ${sceneNo}`;
    const backActionId = `act_back_${ts}`;
    const newPage: StoryPage = {
      id: pageId,
      name,
      kind: "scene",
      theme: {
        bg: "#12101a",
        accent: "#ffb86b",
        bubble: "#241a2b",
        stage: "linear-gradient(160deg,#1b1524 0%,#2a1b2e 55%,#33221f 100%)",
      },
      elements: [
        { id: `el_bg_${ts}`, type: "image", name: "背景", rect: { x: 0, y: 0, w: 100, h: 100 }, props: { tone: "stage" } },
        { id: `el_title_${ts}`, type: "text", name: "标题", rect: { x: 8, y: 12, w: 84, h: 10 }, props: { text: name, tone: "object", fontSize: 14 } },
        { id: `el_back_${ts}`, type: "nav", name: "返回", rect: { x: 6, y: 6, w: 26, h: 7 }, props: { label: "← 返回", actionId: backActionId, tone: "ghost" } },
      ],
    };
    const action: Effect[] = [{ type: "navigate", pageId }];
    mutate((w) => {
      w.pages.push(newPage);
      w.actions.push({ id: actionId, name: `去${name}`, description: "页面跳转", effects: action });
      w.actions.push({ id: backActionId, name: "返回私信", description: "回到私信页", effects: [{ type: "navigate", pageId: page_chat_id }] });
      const cur = w.pages.find((p) => p.id === page.id);
      cur?.elements.push({
        id: `el_entry_${ts}`,
        type: "button",
        name: `去${name}`,
        rect: { x: 6, y: 56, w: 40, h: 7 },
        props: { label: `去${name}`, actionId, tone: "soft" },
      });
    });
    setActivePageId(pageId);
    setSel(null);
  }

  function copyEditorLink(entryId?: string) {
    const entry = entryId ? `&entry=${entryId}` : sel?.kind === "entry" ? `&entry=${sel.entryId}` : "";
    const url = `${window.location.origin}/editor/${workId}?page=${page?.id ?? ""}${entry}`;
    void copyText(url).then(() => notify("已复制编辑器链接", "ok"));
  }

  function focusPath(path: string) {
    const seg = path.split("/").filter(Boolean);
    if (seg[0] === "pages" && seg[1]) {
      setActivePageId(seg[1]);
      if (seg[2] === "elements" && seg[3]) setSel({ kind: "element", pageId: seg[1], elementId: seg[3] });
      else setSel(null);
    } else if (seg[0] === "actions" && seg[1]) {
      setTab("actions");
      setSel({ kind: "action", actionId: seg[1] });
    } else if (seg[0] === "worldBook" && seg[1]) {
      setTab("worldbook");
      setSel({ kind: "entry", entryId: seg[1] });
    }
  }

  async function restoreVersion(versionId: string) {
    if (!versionId) return;
    if (!confirm("把当前草稿恢复为这个版本？会生成一个新版本，历史不会删除。")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/works/${workId}/versions/${versionId}/restore`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        notify(json.message ?? "恢复失败", "err");
        return;
      }
      await load();
      notify(`已恢复：${json.version.label}`, "ok");
    } finally {
      setBusy(false);
    }
  }

  async function undoApply(versionId?: string) {
    if (!versionId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/works/${workId}/versions/${versionId}/restore`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        notify(json.message ?? "撤销失败", "err");
        return;
      }
      await load();
      notify("已撤销这次应用", "ok");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!data || !draft) return;
    const ops = diffToOps(data.work, draft);
    if (!ops.length) {
      notify("没有需要保存的改动", "err");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/works/${workId}/apply`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ baseRevision: data.work.revision, ops, label: "手动调整" }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          notify(`${json.message}，已刷新到最新草稿`, "err");
          await load();
        } else if (res.status === 422) {
          notify(`${json.message}：${json.issues?.[0]?.message ?? ""}`, "err");
        } else {
          notify(json.message ?? "保存失败", "err");
        }
        return;
      }
      const prev = data.versions.filter((v) => v.revision === data.work.revision).at(-1)?.id;
      await load();
      notify(`已保存，生成版本 ${json.version?.label ?? ""}`.trim(), "ok", prev);
    } catch (e) {
      notify(e instanceof Error ? e.message : "网络错误", "err");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (sel?.kind === "element") duplicateElement(sel.pageId, sel.elementId);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (sel?.kind === "element") {
          e.preventDefault();
          deleteElement(sel.pageId, sel.elementId);
        }
        return;
      }
      if (e.key === "Escape") {
        setSel(null);
        setShortcutsOpen(false);
        return;
      }
      if (sel?.kind === "element" && e.key.startsWith("Arrow")) {
        const el = draft?.pages.find((p) => p.id === sel.pageId)?.elements.find((x) => x.id === sel.elementId);
        if (!el) return;
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        updateElement(sel.pageId, sel.elementId, {
          rect: {
            ...el.rect,
            x: Math.max(0, Math.min(100 - el.rect.w, el.rect.x + dx)),
            y: Math.max(0, Math.min(100 - el.rect.h, el.rect.y + dy)),
          },
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (loadError) {
    return (
      <div className="center-screen">
        <div className="card">
          <h1>打不开作品</h1>
          <p className="hint">{loadError}</p>
          <Link className="btn" href="/">
            返回作品列表
          </Link>
        </div>
      </div>
    );
  }

  if (!data || !draft || !page) {
    return (
      <div className="center-screen">
        <p className="hint">正在加载作品…</p>
      </div>
    );
  }

  return (
    <div className="editor">
      <header className="topbar">
        <Link href="/" className="btn btn-ghost">
          ← 作品
        </Link>
        <div className="work-title">
          <strong>{draft.title}</strong>
          <span className={`rev ${dirty ? "rev-dirty" : ""}`}>
            v{draft.revision}
            {dirty ? " · 未保存" : ""}
          </span>
        </div>
        <div className="spacer" />
        <ModelSettings compact />
        <span className={`pill ${data.llm.configured ? "pill-ok" : "pill-warn"}`}>
          {data.llm.configured ? data.llm.model : "离线演示引擎"}
        </span>
        <select className="version-select" value={playVersion} onChange={(e) => setPlayVersion(e.target.value)}>
          {data.versions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}（v{v.revision}）
            </option>
          ))}
        </select>
        <button className="btn btn-ghost" onClick={() => copyEditorLink()}>
          复制链接
        </button>
        <button className="btn btn-ghost" onClick={() => restoreVersion(playVersion)} disabled={busy || !playVersion}>
          恢复此版本
        </button>
        <a className="btn" href={`/play/${workId}/${playVersion}`} target="_blank" rel="noreferrer">
          试玩此版本
        </a>
        <button className="btn btn-primary" onClick={save} disabled={!dirty || busy}>
          {busy ? "保存中…" : "保存"}
        </button>
      </header>

      <div className="editor-body">
        <LeftRail
          work={draft}
          tab={tab}
          onTab={(t) => {
            setTab(t);
            if (t === "character") setSel({ kind: "character" });
            else if (t === "pages") setSel(null);
          }}
          activePageId={page.id}
          onSelectPage={(id) => {
            setActivePageId(id);
            setSel(null);
          }}
          selection={sel}
          onSelectEntry={(id) => {
            setTab("worldbook");
            setSel({ kind: "entry", entryId: id });
          }}
          onSelectAction={(id) => {
            setTab("actions");
            setSel({ kind: "action", actionId: id });
          }}
          onAddEntry={addEntry}
          onAddPage={addPage}
          onAddAction={addAction}
          affected={
            impact
              ? { pageIds: impact.pageIds, actionIds: impact.actionIds, entryIds: impact.entryIds }
              : undefined
          }
        />

        <main className="center">
          <div className="canvas-bar">
            <div className="canvas-title">
              <strong>{page.name}</strong> <span className="hint">· {page.kind}</span>
              <button className="tool-chip" style={{ marginLeft: 8 }} onClick={() => setShortcutsOpen(true)}>
                ⌨ 快捷键
              </button>
            </div>
            <div className="canvas-tools">
              <span className="hint">添加：</span>
              {(["button", "hotspot", "text", "image", "nav"] as ElementType[]).map((t) => (
                <button key={t} className="tool-chip" onClick={() => addElement(t)}>
                  + {t === "button" ? "按钮" : t === "hotspot" ? "热区" : t === "text" ? "文字" : t === "image" ? "图片" : "导航"}
                </button>
              ))}
            </div>
          </div>
          <div className="stage-outer">
            <div className="phone-frame">
              <div className="phone-notch" />
              <PageView
                work={draft}
                page={page}
                messages={[]}
                editable
                affectedElementIds={impact?.elements.filter((e) => e.pageId === page.id).map((e) => e.elementId)}
                ghostElements={ghostElements.filter((g) => g.pageId === page.id).map((g) => g.element)}
                onDropAction={handleDropAction}
                selectedElementId={sel?.kind === "element" && sel.pageId === page.id ? sel.elementId : null}
                onSelectElement={(elementId) =>
                  setSel({ kind: "element", pageId: page.id, elementId })
                }
                onRectChange={(elementId, rect) =>
                  updateElement(page.id, elementId, {
                    rect: {
                      x: Math.round(rect.x),
                      y: Math.round(rect.y),
                      w: Math.round(rect.w),
                      h: Math.round(rect.h),
                    },
                  })
                }
              />
            </div>
            <p className="stage-caption">390 × 760 · 手机宽度预览</p>
          </div>
        </main>

        <aside className="right">
          <AssistantPanel
            data={data}
            dirty={dirty}
            selection={sel}
            onApplied={(_work, versions, prevVersionId) => {
              void load();
              const label = versions.at(-1)?.label ?? "新版本";
              notify(`已应用 AI 改动：${label}`, "ok", prevVersionId);
            }}
            onRefresh={load}
            onToast={notify}
            onProposalChange={setActiveProposal}
            onFocusPath={focusPath}
          />
          <Inspector
            work={draft}
            page={page}
            selection={sel}
            onElementChange={updateElement}
            onDeleteElement={deleteElement}
            onPageChange={updatePage}
            onEntryChange={updateEntry}
            onDeleteEntry={deleteEntry}
            onActionChange={updateAction}
            onDeleteAction={deleteAction}
            onCharacterChange={updateCharacter}
            onOpeningChange={updateOpening}
            onCopyEntry={copyEditorLink}
            onClear={() => setSel(null)}
          />
        </aside>
      </div>

      {shortcutsOpen && (
        <div className="shortcuts-mask" onClick={() => setShortcutsOpen(false)}>
          <div className="shortcuts-card" onClick={(e) => e.stopPropagation()}>
            <h3>快捷键</h3>
            <ul>
              <li><kbd>Delete</kbd> / <kbd>Backspace</kbd> 删除选中元素</li>
              <li><kbd>Esc</kbd> 取消选择</li>
              <li><kbd>← ↑ → ↓</kbd> 移动 1%，按住 <kbd>Shift</kbd> 移动 5%</li>
              <li><kbd>⌘/Ctrl + D</kbd> 复制元素</li>
              <li><kbd>⌘/Ctrl + S</kbd> 保存草稿</li>
              <li>拖动作到画布：空白处新建按钮，元素上则绑定</li>
            </ul>
            <button className="btn btn-primary" onClick={() => setShortcutsOpen(false)}>知道了</button>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast toast-${toast.tone}`}>
          <span>{toast.msg}</span>
          {toast.undoVersionId && (
            <button className="toast-action" onClick={() => undoApply(toast.undoVersionId)}>
              撤销
            </button>
          )}
        </div>
      )}
    </div>
  );
}
