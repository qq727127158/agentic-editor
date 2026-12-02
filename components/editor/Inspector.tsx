"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { llmHeaders } from "@/lib/llm-client";
import type { Character, Effect, StoryAction, StoryElement, StoryPage, Work, WorldEntry } from "@/lib/types";
import type { Selection } from "./types";

const TONES = ["primary", "ghost", "soft", "danger"] as const;

export function Inspector({
  work,
  page,
  selection,
  onElementChange,
  onDeleteElement,
  onPageChange,
  onEntryChange,
  onDeleteEntry,
  onActionChange,
  onDeleteAction,
  onCharacterChange,
  onOpeningChange,
  onCopyEntry,
  onClear,
}: {
  work: Work;
  page: StoryPage;
  selection: Selection;
  onElementChange: (pageId: string, elementId: string, patch: Partial<StoryElement>, props?: Record<string, unknown>) => void;
  onDeleteElement: (pageId: string, elementId: string) => void;
  onPageChange: (pageId: string, patch: Partial<StoryPage>) => void;
  onEntryChange: (entryId: string, patch: Partial<WorldEntry>) => void;
  onDeleteEntry: (entryId: string) => void;
  onActionChange: (actionId: string, patch: Partial<StoryAction>) => void;
  onDeleteAction: (actionId: string) => void;
  onCharacterChange: (patch: Partial<Character>) => void;
  onOpeningChange: (patch: Partial<Work["opening"]>) => void;
  onCopyEntry: (entryId: string) => void;
  onClear: () => void;
}) {
  const [portraitHint, setPortraitHint] = useState("");
  const [portraitBusy, setPortraitBusy] = useState(false);
  const [portraitMsg, setPortraitMsg] = useState<string | null>(null);

  async function generatePortrait() {
    setPortraitBusy(true);
    setPortraitMsg(null);
    try {
      const res = await fetch("/api/portrait", {
        method: "POST",
        headers: { "content-type": "application/json", ...llmHeaders() },
        body: JSON.stringify({ workId: work.id, hint: portraitHint }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPortraitMsg(json.message ?? "生成失败");
        return;
      }
      onCharacterChange({ portrait: json.url });
      setPortraitMsg(`已生成（${json.provider}），点「保存」写入草稿`);
    } catch (e) {
      setPortraitMsg(e instanceof Error ? e.message : "网络错误");
    } finally {
      setPortraitBusy(false);
    }
  }

  let body: React.ReactNode = (
    <div className="form">
      <p className="hint" style={{ marginTop: 0 }}>
        当前页面：{page.name}（{page.kind}）。点画布里的元素可以编辑；也可以直接用画布上方的「添加」按钮加元素。
      </p>
      <div className="form-row">
        <label>页面名称</label>
        <input value={page.name} onChange={(e) => onPageChange(page.id, { name: e.target.value })} />
      </div>
      <div className="form-row">
        <label>背景色</label>
        <input type="color" value={page.theme.bg} onChange={(e) => onPageChange(page.id, { theme: { ...page.theme, bg: e.target.value } })} />
      </div>
      <div className="form-row">
        <label>强调色（玩家气泡 / 主按钮）</label>
        <input
          type="color"
          value={page.theme.accent}
          onChange={(e) => onPageChange(page.id, { theme: { ...page.theme, accent: e.target.value } })}
        />
      </div>
      <div className="form-row">
        <label>对方气泡色</label>
        <input
          type="color"
          value={page.theme.bubble}
          onChange={(e) => onPageChange(page.id, { theme: { ...page.theme, bubble: e.target.value } })}
        />
      </div>
      <div className="form-row">
        <label>场景背景（CSS 渐变，可选）</label>
        <input
          value={page.theme.stage ?? ""}
          placeholder="linear-gradient(...)"
          onChange={(e) => onPageChange(page.id, { theme: { ...page.theme, stage: e.target.value } })}
        />
      </div>
      <p className="hint">页面 id：{page.id}</p>
    </div>
  );

  if (selection?.kind === "element") {
    const page = work.pages.find((p) => p.id === selection.pageId);
    const el = page?.elements.find((e) => e.id === selection.elementId);
    if (el && page) {
      body = (
        <div className="form">
          <div className="form-row">
            <label>名称</label>
            <input value={el.name} onChange={(e) => onElementChange(page.id, el.id, { name: e.target.value })} />
          </div>
          <div className="form-row">
            <label>类型</label>
            <input value={el.type} readOnly />
          </div>
          {(el.type === "button" || el.type === "nav" || el.type === "hotspot") && (
            <>
              <div className="form-row">
                <label>文案</label>
                <input
                  value={String(el.props.label ?? "")}
                  onChange={(e) => onElementChange(page.id, el.id, {}, { label: e.target.value })}
                />
              </div>
              <div className="form-row">
                <label>触发动作</label>
                <select
                  value={String(el.props.actionId ?? "")}
                  onChange={(e) => onElementChange(page.id, el.id, {}, { actionId: e.target.value })}
                >
                  <option value="">（无）</option>
                  {work.actions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.id}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>样式</label>
                <select
                  value={String(el.props.tone ?? "primary")}
                  onChange={(e) => onElementChange(page.id, el.id, {}, { tone: e.target.value })}
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {el.type === "text" && (
            <div className="form-row">
              <label>文字</label>
              <input
                value={String(el.props.text ?? "")}
                onChange={(e) => onElementChange(page.id, el.id, {}, { text: e.target.value })}
              />
            </div>
          )}
          {el.type === "image" && (
            <>
              <div className="form-row">
                <label>图片地址（留空则用渐变背景）</label>
                <input
                  value={String(el.props.src ?? "")}
                  placeholder="/uploads/xxx.png"
                  onChange={(e) => onElementChange(page.id, el.id, {}, { src: e.target.value })}
                />
              </div>
              <div className="form-row">
                <label>上传图片（≤5MB）</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.append("file", file);
                    const res = await fetch("/api/uploads", { method: "POST", body: fd });
                    const json = await res.json();
                    if (!res.ok) {
                      alert(json.message ?? "上传失败");
                      return;
                    }
                    onElementChange(page.id, el.id, {}, { src: json.url });
                  }}
                />
              </div>
              {el.props.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="asset-thumb" src={String(el.props.src)} alt="素材预览" />
              ) : null}
            </>
          )}
          {el.type === "text" && (
            <div className="form-row">
              <label>字号</label>
              <input
                type="number"
                value={Number(el.props.fontSize ?? 12)}
                onChange={(e) => onElementChange(page.id, el.id, {}, { fontSize: Number(e.target.value) })}
              />
            </div>
          )}
          {el.type === "composer" && (
            <div className="form-row">
              <label>占位文案</label>
              <input
                value={String(el.props.placeholder ?? "")}
                onChange={(e) => onElementChange(page.id, el.id, {}, { placeholder: e.target.value })}
              />
            </div>
          )}
          <div className="grid4">
            {(["x", "y", "w", "h"] as const).map((k) => (
              <div className="form-row" key={k}>
                <label>{k.toUpperCase()} %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={el.rect[k]}
                  onChange={(e) =>
                    onElementChange(page.id, el.id, { rect: { ...el.rect, [k]: Number(e.target.value) } })
                  }
                />
              </div>
            ))}
          </div>
          <div className="row">
            <button className="btn btn-danger" onClick={() => onDeleteElement(page.id, el.id)}>
              删除元素
            </button>
          </div>
          <p className="hint">元素 id：{el.id}</p>
        </div>
      );
    }
  }

  if (selection?.kind === "entry") {
    const entry = work.worldBook.find((w) => w.id === selection.entryId);
    if (entry) {
      body = (
        <div className="form">
          <div className="form-row">
            <label>标题</label>
            <input value={entry.title} onChange={(e) => onEntryChange(entry.id, { title: e.target.value })} />
          </div>
          <div className="form-row">
            <label>关键词（逗号分隔）</label>
            <input
              value={entry.keys.join("、")}
              onChange={(e) =>
                onEntryChange(entry.id, {
                  keys: e.target.value
                    .split(/[,，、\s]+/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="form-row">
            <label>内容</label>
            <textarea rows={5} value={entry.content} onChange={(e) => onEntryChange(entry.id, { content: e.target.value })} />
          </div>
          <div className="form-row">
            <label>前置 flag（全部满足）</label>
            <input
              value={entry.requireFlags.join("、")}
              placeholder="例如 placed_late_snack"
              onChange={(e) =>
                onEntryChange(entry.id, {
                  requireFlags: e.target.value
                    .split(/[,，、\s]+/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="form-row">
            <label>排除 flag（任一满足则不注入）</label>
            <input
              value={entry.excludeFlags.join("、")}
              onChange={(e) =>
                onEntryChange(entry.id, {
                  excludeFlags: e.target.value
                    .split(/[,，、\s]+/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="form-row inline">
            <label>
              <input
                type="checkbox"
                checked={entry.enabled}
                onChange={(e) => onEntryChange(entry.id, { enabled: e.target.checked })}
              />{" "}
              启用
            </label>
            <div className="form-row">
              <label>优先级</label>
              <input
                type="number"
                value={entry.priority}
                onChange={(e) => onEntryChange(entry.id, { priority: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="row">
            <button className="btn btn-ghost" onClick={() => onCopyEntry(entry.id)}>
              复制条目链接
            </button>
            <button className="btn btn-danger" onClick={() => onDeleteEntry(entry.id)}>
              删除条目
            </button>
          </div>
          <p className="hint">条目 id：{entry.id}</p>
        </div>
      );
    }
  }

  if (selection?.kind === "character") {
    body = (
      <div className="form">
        <div className="character-preview">
          <Avatar character={work.character} size={56} />
          <div>
            <strong>{work.character.name}</strong>
            <p className="hint">头像与设定会用于私信、消息气泡和角色卡。</p>
          </div>
        </div>
        <div className="form-row">
          <label>角色名</label>
          <input value={work.character.name} onChange={(e) => onCharacterChange({ name: e.target.value })} />
        </div>
        <div className="form-row">
          <label>头像 Emoji（没有立绘时的兜底）</label>
          <input value={work.character.avatar} onChange={(e) => onCharacterChange({ avatar: e.target.value })} />
        </div>
        <div className="form-row">
          <label>立绘地址（SVG / PNG / 上传后的 /uploads/...）</label>
          <input
            value={work.character.portrait ?? ""}
            placeholder="/avatar-xiaoman.svg"
            onChange={(e) => onCharacterChange({ portrait: e.target.value })}
          />
        </div>
        <div className="portrait-gen">
          <label>AI 生成头像</label>
          <div className="portrait-gen-row">
            <input
              value={portraitHint}
              placeholder="风格提示：冷色 / 短发 / 戴耳机…"
              onChange={(e) => setPortraitHint(e.target.value)}
            />
            <button className="btn btn-primary" type="button" onClick={generatePortrait} disabled={portraitBusy}>
              {portraitBusy ? "生成中…" : "生成"}
            </button>
          </div>
          {portraitMsg && <p className="hint">{portraitMsg}</p>}
        </div>
        <div className="form-row">
          <label>人设</label>
          <textarea rows={4} value={work.character.persona} onChange={(e) => onCharacterChange({ persona: e.target.value })} />
        </div>
        <div className="form-row">
          <label>说话方式</label>
          <textarea
            rows={3}
            value={work.character.speakingStyle}
            onChange={(e) => onCharacterChange({ speakingStyle: e.target.value })}
          />
        </div>
        <h3>开场</h3>
        <div className="form-row">
          <label>旁白</label>
          <textarea rows={3} value={work.opening.narration} onChange={(e) => onOpeningChange({ narration: e.target.value })} />
        </div>
        <div className="form-row">
          <label>第一条私信</label>
          <textarea
            rows={3}
            value={work.opening.firstMessage}
            onChange={(e) => onOpeningChange({ firstMessage: e.target.value })}
          />
        </div>
      </div>
    );
  }

  if (selection?.kind === "action") {
    const action = work.actions.find((a) => a.id === selection.actionId);
    if (action) {
      const setEffect = (index: number, effect: Effect) =>
        onActionChange(action.id, { effects: action.effects.map((e, i) => (i === index ? effect : e)) });
      const removeEffect = (index: number) =>
        onActionChange(action.id, { effects: action.effects.filter((_, i) => i !== index) });
      const defaults: Record<Effect["type"], Effect> = {
        addMessage: { type: "addMessage", from: "system", text: "发生了一件事。" },
        navigate: { type: "navigate", pageId: work.pages[0]?.id ?? "" },
        setFlag: { type: "setFlag", flag: "new_flag", value: true },
        setVar: { type: "setVar", key: "value", value: 0 },
        addItem: { type: "addItem", item: "物品" },
      };

      body = (
        <div className="form">
          <div className="form-row">
            <label>动作名称</label>
            <input value={action.name} onChange={(e) => onActionChange(action.id, { name: e.target.value })} />
          </div>
          <div className="form-row">
            <label>说明</label>
            <input
              value={action.description}
              onChange={(e) => onActionChange(action.id, { description: e.target.value })}
            />
          </div>
          <div className="form-row">
            <label>效果（按顺序执行）</label>
            <div className="effect-editor">
              {action.effects.map((ef, i) => (
                <div className="effect-row" key={i}>
                  <div className="effect-head">
                    <select
                      value={ef.type}
                      onChange={(e) => setEffect(i, defaults[e.target.value as Effect["type"]])}
                    >
                      <option value="addMessage">发一条消息</option>
                      <option value="navigate">跳转页面</option>
                      <option value="setFlag">设置标记</option>
                      <option value="setVar">设置变量</option>
                      <option value="addItem">获得物品</option>
                    </select>
                    <button className="btn btn-tiny" onClick={() => removeEffect(i)} type="button">
                      删除
                    </button>
                  </div>
                  <div className="effect-fields">
                    {ef.type === "addMessage" && (
                      <>
                        <select
                          value={ef.from}
                          onChange={(e) => setEffect(i, { ...ef, from: e.target.value as "character" | "system" })}
                        >
                          <option value="system">旁白（居中）</option>
                          <option value="character">角色说</option>
                        </select>
                        <input
                          value={ef.text}
                          placeholder="消息内容"
                          onChange={(e) => setEffect(i, { ...ef, text: e.target.value })}
                        />
                      </>
                    )}
                    {ef.type === "navigate" && (
                      <select value={ef.pageId} onChange={(e) => setEffect(i, { ...ef, pageId: e.target.value })}>
                        {work.pages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {ef.type === "setFlag" && (
                      <>
                        <input value={ef.flag} placeholder="flag 名称" onChange={(e) => setEffect(i, { ...ef, flag: e.target.value })} />
                        <select
                          value={String(ef.value)}
                          onChange={(e) => setEffect(i, { ...ef, value: e.target.value === "true" })}
                        >
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      </>
                    )}
                    {ef.type === "setVar" && (
                      <>
                        <input value={ef.key} placeholder="变量名" onChange={(e) => setEffect(i, { ...ef, key: e.target.value })} />
                        <input
                          value={String(ef.value)}
                          placeholder="值"
                          onChange={(e) => setEffect(i, { ...ef, value: e.target.value })}
                        />
                      </>
                    )}
                    {ef.type === "addItem" && (
                      <input value={ef.item} placeholder="物品名" onChange={(e) => setEffect(i, { ...ef, item: e.target.value })} />
                    )}
                  </div>
                </div>
              ))}
              <button
                className="btn btn-ghost btn-block"
                type="button"
                onClick={() => onActionChange(action.id, { effects: [...action.effects, defaults.addMessage] })}
              >
                + 添加效果
              </button>
            </div>
          </div>
          <div className="row">
            <button className="btn btn-danger" onClick={() => onDeleteAction(action.id)}>
              删除动作
            </button>
          </div>
          <p className="hint">动作 id：{action.id}</p>
        </div>
      );
    }
  }

  return (
    <section className="panel inspector">
      <header className="panel-head">
        <h2>属性</h2>
        {selection && (
          <button className="btn btn-tiny" onClick={onClear}>
            取消选择
          </button>
        )}
      </header>
      <div className="panel-body">{body}</div>
    </section>
  );
}
