"use client";

import type { Work } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import type { Selection } from "./types";

export type LeftTab = "pages" | "actions" | "worldbook" | "character";

export function LeftRail({
  work,
  tab,
  onTab,
  activePageId,
  onSelectPage,
  selection,
  onSelectEntry,
  onSelectAction,
  onAddEntry,
  onAddPage,
  onAddAction,
  affected,
}: {
  work: Work;
  tab: LeftTab;
  onTab: (t: LeftTab) => void;
  activePageId: string;
  onSelectPage: (id: string) => void;
  selection: Selection;
  onSelectEntry: (id: string) => void;
  onSelectAction: (id: string) => void;
  onAddEntry: () => void;
  onAddPage: () => void;
  onAddAction: () => void;
  affected?: { pageIds: string[]; actionIds: string[]; entryIds: string[] };
}) {
  return (
    <aside className="left">
      <div className="tabs">
        <button className={tab === "pages" ? "is-active" : ""} onClick={() => onTab("pages")}>
          页面 {work.pages.length}
        </button>
        <button className={tab === "actions" ? "is-active" : ""} onClick={() => onTab("actions")}>
          动作 {work.actions.length}
        </button>
        <button className={tab === "worldbook" ? "is-active" : ""} onClick={() => onTab("worldbook")}>
          世界书 {work.worldBook.length}
        </button>
        <button className={tab === "character" ? "is-active" : ""} onClick={() => onTab("character")}>
          角色
        </button>
      </div>

      <div className="left-body">
        {tab === "pages" && (
          <button className="btn btn-ghost btn-block" onClick={onAddPage}>
            + 新建场景页
          </button>
        )}
        {tab === "pages" &&
          work.pages.map((p) => (
            <button
              key={p.id}
              className={`list-item ${p.id === activePageId ? "is-active" : ""}`}
              onClick={() => onSelectPage(p.id)}
            >
              <span className={`kind-badge kind-${p.kind}`}>{p.kind}</span>
              <span className="list-main">
                <strong>{p.name}</strong>
                <small>{p.elements.length} 个元素 · {p.id}</small>
              </span>
              {affected?.pageIds.includes(p.id) && <span className="affected-tag">改动</span>}
            </button>
          ))}

        {tab === "actions" && (
          <>
            <button className="btn btn-ghost btn-block" onClick={onAddAction}>
              + 新建动作
            </button>
            <p className="hint" style={{ margin: "0 4px 6px" }}>
              把动作拖到画布空白处会新建按钮，拖到已有元素上则绑定。
            </p>
          </>
        )}
        {tab === "actions" &&
          work.actions.map((a) => (
            <button
              key={a.id}
              draggable
              title="拖到画布或元素上绑定"
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-ae-action", a.id);
                e.dataTransfer.effectAllowed = "copy";
              }}
              className={`list-item action-draggable ${
                selection?.kind === "action" && selection.actionId === a.id ? "is-active" : ""
              }`}
              onClick={() => onSelectAction(a.id)}
            >
              <span className="kind-badge kind-act">act</span>
              <span className="list-main">
                <strong>{a.name}</strong>
                <small>
                  {a.effects.length} 个效果 · {a.id}
                </small>
              </span>
              {affected?.actionIds.includes(a.id) && <span className="affected-tag">改动</span>}
            </button>
          ))}

        {tab === "character" && (
          <div className="character-card">
            <div className="character-avatar">
              <Avatar character={work.character} size={84} />
            </div>
            <strong>{work.character.name}</strong>
            <p className="hint">{work.character.persona.slice(0, 60)}…</p>
            <p className="hint">在右侧「属性」里编辑角色设定与开场。</p>
          </div>
        )}

        {tab === "worldbook" && (
          <>
            <button className="btn btn-ghost btn-block" onClick={onAddEntry}>
              + 新建条目
            </button>
            {work.worldBook.map((w) => (
              <button
                key={w.id}
                className={`list-item ${selection?.kind === "entry" && selection.entryId === w.id ? "is-active" : ""}`}
                onClick={() => onSelectEntry(w.id)}
              >
                <span className={`kind-badge ${w.enabled ? "kind-wb" : "kind-off"}`}>wb</span>
                <span className="list-main">
                  <strong>{w.title}</strong>
                  <small>
                    {w.keys.join(" / ")}
                    {w.requireFlags.length > 0 && ` · 需 ${w.requireFlags.join(",")}`}
                  </small>
                </span>
                {affected?.entryIds.includes(w.id) && <span className="affected-tag">改动</span>}
              </button>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}
