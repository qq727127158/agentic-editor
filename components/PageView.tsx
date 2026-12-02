"use client";

import { useEffect, useRef, useState } from "react";
import type { Message, SessionState, StoryElement, StoryPage, Work } from "@/lib/types";
import dynamic from "next/dynamic";
import { Avatar } from "./Avatar";

const Room3D = dynamic(() => import("./Room3D").then((m) => m.Room3D), { ssr: false });

interface PageViewProps {
  work: Work;
  page: StoryPage;
  messages: Message[];
  state?: SessionState;
  busy?: boolean;
  editable?: boolean;
  selectedElementId?: string | null;
  affectedElementIds?: string[];
  ghostElements?: StoryElement[];
  onAction?: (actionId: string, elementId: string) => void;
  onSend?: (text: string) => void;
  onSelectElement?: (elementId: string) => void;
  onRectChange?: (elementId: string, rect: StoryElement["rect"]) => void;
  onDragEnd?: () => void;
  onDropAction?: (actionId: string, point: { x: number; y: number }, targetElementId?: string) => void;
}

function rectStyle(rect: StoryElement["rect"]): React.CSSProperties {
  return { left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` };
}

export function PageView({
  work,
  page,
  messages,
  busy,
  editable,
  selectedElementId,
  affectedElementIds,
  ghostElements,
  onAction,
  onSend,
  onSelectElement,
  onRectChange,
  onDragEnd,
  onDropAction,
}: PageViewProps) {
  const [text, setText] = useState("");
  const [threeFailed, setThreeFailed] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const resizeRef = useRef<{
    id: string;
    handle: string;
    startX: number;
    startY: number;
    rect: StoryElement["rect"];
    stageW: number;
    stageH: number;
  } | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    rect: StoryElement["rect"];
    stageW: number;
    stageH: number;
  } | null>(null);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, page.id]);

  const send = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSend?.(value);
    setText("");
  };

  const actionOf = (el: StoryElement) => (el.props?.actionId as string | undefined) ?? "";

  const rawStage = page.theme.stage?.trim() ?? "";
  const stageBg = /^(#|rgb|hsl|linear-gradient|radial-gradient|url\()/i.test(rawStage)
    ? rawStage
    : `linear-gradient(160deg, ${page.theme.bg} 0%, ${page.theme.bubble} 70%, ${page.theme.accent}22 100%)`;

  const isChat = page.kind === "chat";
  const is3D = page.theme.stage === "3d:living" && !threeFailed;
  const roomHotspot = is3D ? page.elements.find((e) => e.type === "hotspot") : undefined;
  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      lastUserIndex = i;
      break;
    }
  }
  const hasReplyAfterLastUser = lastUserIndex >= 0 && messages.slice(lastUserIndex + 1).some((m) => m.role === "character");

  return (
    <div
      className={`page-view ${isChat ? "pv-page-chat" : ""}`}
      style={{ backgroundColor: page.theme.bg }}
      onDragOver={(e) => {
        if (!editable || !onDropAction) return;
        if (!e.dataTransfer.types.includes("application/x-ae-action")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        if (!editable || !onDropAction) return;
        const actionId = e.dataTransfer.getData("application/x-ae-action");
        if (!actionId) return;
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        onDropAction(actionId, {
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
        });
      }}
    >
      {isChat ? (
        <div className="pv-chrome">
          <div className="pv-statusbar">
            <span>02:14</span>
            <span className="pv-status-icons">
              <i className="pv-signal" />
              5G
              <i className="pv-battery" />
            </span>
          </div>
          <div className="pv-chat-head">
            <div className="pv-chat-avatar">
              <Avatar character={work.character} size={32} />
            </div>
            <div className="pv-chat-id">
              <strong>{work.character.name}</strong>
              <small>
                <i className={`pv-online-dot ${busy ? "is-typing" : ""}`} />
                {busy ? "正在输入…" : "在线"}
              </small>
            </div>
            <span className="pv-chat-more">···</span>
          </div>
        </div>
      ) : (
        <div className="pv-statusbar pv-statusbar-scene">
          <span>02:14</span>
          <span className="pv-status-icons">
            <i className="pv-signal" />
            5G
            <i className="pv-battery" />
          </span>
        </div>
      )}
      {is3D && (
        <div className="pv-3d">
          <Room3D
            interactive={!editable}
            hint="拖动看看房间，点茶几放下夜宵"
            onPick={() => {
              if (roomHotspot?.props?.actionId) onAction?.(String(roomHotspot.props.actionId), roomHotspot.id);
            }}
            onSelect={() => {
              if (roomHotspot) onSelectElement?.(roomHotspot.id);
            }}
            onFail={() => setThreeFailed(true)}
          />
        </div>
      )}
      {page.elements.map((el) => {
        if (is3D && (el.type === "image" || el.type === "text" || el.type === "hotspot")) return null;
        const style = rectStyle(el.rect);
        if (el.type === "image") {
          const src = typeof el.props?.src === "string" ? el.props.src : "";
          if (src) {
            return (
              <div key={el.id} className="pv-image pv-image-photo" style={style}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={el.name} />
              </div>
            );
          }
          return (
            <div
              key={el.id}
              className={`pv-image ${el.props?.tone === "stage" ? "pv-image-stage" : ""}`}
              style={{ ...style, background: stageBg }}
            >
              {el.props?.tone !== "stage" && <span>{String(el.props?.text ?? el.name)}</span>}
            </div>
          );
        }
        if (el.type === "text") {
          const isObject = el.props?.tone === "object";
          return (
            <div
              key={el.id}
              className={`pv-text ${isObject ? "pv-text-object" : ""}`}
              style={{
                ...style,
                textAlign: (el.props?.align as "left" | "center" | "right") ?? (isObject ? "center" : "left"),
                fontSize: `${el.props?.fontSize ?? 12}px`,
              }}
            >
              {el.props?.icon ? <span className="pv-text-icon">{String(el.props.icon)}</span> : null}
              <span>{String(el.props?.text ?? el.name)}</span>
            </div>
          );
        }
        if (el.type === "chat") {
          return (
            <div key={el.id} className={`pv-thread ${isChat ? "pv-thread-chat" : ""}`} style={style} ref={threadRef}>
              <div className="pv-day">今天 02:14</div>
              {editable && messages.length === 0 && (
                <div className="pv-ghosts">
                  <div className="pv-row">
                    <div className="pv-avatar">
                      <Avatar character={work.character} size={26} />
                    </div>
                    <div className="pv-bubble" style={{ background: page.theme.bubble }}>
                      {work.opening.firstMessage}
                    </div>
                  </div>
                  <div className="pv-row pv-row-mine">
                    <div className="pv-bubble pv-bubble-mine" style={{ background: page.theme.accent }}>
                      （玩家回复会出现在这里）
                    </div>
                  </div>
                </div>
              )}
              {messages.map((m, i) => {
                if (m.role === "system")
                  return (
                    <div key={m.id} className="pv-system">
                      {m.text}
                    </div>
                  );
                const mine = m.role === "user";
                const prev = messages[i - 1];
                const grouped = !!prev && prev.role === m.role;
                const showRead = mine && i === lastUserIndex && hasReplyAfterLastUser;
                return (
                  <div key={m.id} className={`pv-row ${mine ? "pv-row-mine" : ""} ${grouped ? "pv-row-grouped" : ""}`}>
                    {!mine &&
                      (grouped ? (
                        <div className="pv-avatar-spacer" />
                      ) : (
                        <div className="pv-avatar">
                          <Avatar character={work.character} size={26} />
                        </div>
                      ))}
                    <div className="pv-stack">
                      <div
                        className={`pv-bubble ${mine ? "pv-bubble-mine" : ""}`}
                        style={mine ? { background: page.theme.accent } : { background: page.theme.bubble }}
                      >
                        {m.text}
                      </div>
                      {showRead && <span className="pv-read">已读</span>}
                    </div>
                  </div>
                );
              })}
              {busy && (
                <div className="pv-row">
                  <div className="pv-avatar">
                    <Avatar character={work.character} size={26} />
                  </div>
                  <div className="pv-bubble pv-typing" style={{ background: page.theme.bubble }}>
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              )}
            </div>
          );
        }
        if (el.type === "composer") {
          return (
            <div key={el.id} className="pv-composer" style={style}>
              <input
                value={text}
                placeholder={String(el.props?.placeholder ?? "说点什么…")}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <button type="button" onClick={send} disabled={busy || !text.trim()}>
                发送
              </button>
            </div>
          );
        }
        if (el.type === "hotspot") {
          return (
            <button
              key={el.id}
              type="button"
              className="pv-hotspot"
              style={style}
              onClick={() => onAction?.(actionOf(el), el.id)}
              aria-label={String(el.props?.label ?? el.name)}
            >
              <span className="pv-hotspot-dot" />
              {!editable && <span className="pv-hotspot-label">{String(el.props?.label ?? el.name)}</span>}
            </button>
          );
        }
        // button / nav
        return (
          <button
            key={el.id}
            type="button"
            className={`pv-btn pv-btn-${String(el.props?.tone ?? "primary")}`}
            style={style}
            onClick={() => onAction?.(actionOf(el), el.id)}
          >
            {String(el.props?.label ?? el.name)}
          </button>
        );
      })}

      <div className="pv-home-bar" />
      {editable && (
        <div className="pv-edit-layer">
          {(ghostElements ?? []).map((el) => (
            <div
              key={`ghost_${el.id}`}
              className="pv-edit-box is-ghost"
              style={rectStyle(el.rect)}
              title="AI 将新增的元素"
            >
              <span className="pv-edit-tag">将新增 · {el.type}</span>
            </div>
          ))}
          {page.elements
            .filter((el) => !(is3D && (el.type === "text" || el.type === "image" || el.type === "hotspot")))
            .map((el) => (
            <div
              key={el.id}
              className={`pv-edit-box ${selectedElementId === el.id ? "is-selected" : ""} ${
                affectedElementIds?.includes(el.id) ? "is-affected" : ""
              } ${dropTarget === el.id ? "is-drop" : ""}`}
              style={rectStyle(el.rect)}
              data-element-id={el.id}
              onPointerDown={(e) => {
                const layer = e.currentTarget.parentElement;
                if (!layer) return;
                onSelectElement?.(el.id);
                const box = layer.getBoundingClientRect();
                dragRef.current = {
                  id: el.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  rect: { ...el.rect },
                  stageW: box.width,
                  stageH: box.height,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current;
                if (!drag || drag.id !== el.id || !onRectChange) return;
                const dx = ((e.clientX - drag.startX) / drag.stageW) * 100;
                const dy = ((e.clientY - drag.startY) / drag.stageH) * 100;
                const clamp = (v: number, max: number) => Math.min(Math.max(Math.round(v), 0), Math.max(max, 0));
                onRectChange(el.id, {
                  x: clamp(drag.rect.x + dx, 100 - drag.rect.w),
                  y: clamp(drag.rect.y + dy, 100 - drag.rect.h),
                  w: drag.rect.w,
                  h: drag.rect.h,
                });
              }}
              onPointerUp={() => {
                if (dragRef.current) {
                  dragRef.current = null;
                  onDragEnd?.();
                }
              }}
              onDragOver={(e) => {
                if (!editable || !onDropAction) return;
                if (!e.dataTransfer.types.includes("application/x-ae-action")) return;
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "copy";
                setDropTarget(el.id);
              }}
              onDragLeave={() => setDropTarget((cur) => (cur === el.id ? null : cur))}
              onDrop={(e) => {
                if (!editable || !onDropAction) return;
                const actionId = e.dataTransfer.getData("application/x-ae-action");
                if (!actionId) return;
                e.preventDefault();
                e.stopPropagation();
                setDropTarget(null);
                onDropAction(actionId, { x: 0, y: 0 }, el.id);
              }}
            >
              <span className="pv-edit-tag">
                {el.type} · {el.name}
              </span>
              {selectedElementId === el.id &&
                ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((h) => (
                  <span
                    key={h}
                    className={`pv-edit-handle h-${h}`}
                    onPointerDown={(e) => {
                      const layer = e.currentTarget.closest(".pv-edit-layer");
                      if (!layer || !onRectChange) return;
                      e.stopPropagation();
                      e.preventDefault();
                      const box = (layer as HTMLElement).getBoundingClientRect();
                      resizeRef.current = {
                        id: el.id,
                        handle: h,
                        startX: e.clientX,
                        startY: e.clientY,
                        rect: { ...el.rect },
                        stageW: box.width,
                        stageH: box.height,
                      };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      const rs = resizeRef.current;
                      if (!rs || rs.id !== el.id || !onRectChange) return;
                      const MIN = 4;
                      const dx = ((e.clientX - rs.startX) / rs.stageW) * 100;
                      const dy = ((e.clientY - rs.startY) / rs.stageH) * 100;
                      const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
                      let { x, y, w, h: hh } = rs.rect;
                      if (rs.handle.includes("e")) w = clamp(rs.rect.w + dx, MIN, 100 - rs.rect.x);
                      if (rs.handle.includes("s")) hh = clamp(rs.rect.h + dy, MIN, 100 - rs.rect.y);
                      if (rs.handle.includes("w")) {
                        const nx = clamp(rs.rect.x + dx, 0, rs.rect.x + rs.rect.w - MIN);
                        w = rs.rect.w - (nx - rs.rect.x);
                        x = nx;
                      }
                      if (rs.handle.includes("n")) {
                        const ny = clamp(rs.rect.y + dy, 0, rs.rect.y + rs.rect.h - MIN);
                        hh = rs.rect.h - (ny - rs.rect.y);
                        y = ny;
                      }
                      onRectChange(el.id, {
                        x: Math.round(x),
                        y: Math.round(y),
                        w: Math.round(w),
                        h: Math.round(hh),
                      });
                    }}
                    onPointerUp={() => {
                      if (resizeRef.current) {
                        resizeRef.current = null;
                        onDragEnd?.();
                      }
                    }}
                  />
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default PageView;
