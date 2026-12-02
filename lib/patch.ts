import type {
  Change,
  ElementType,
  PatchOp,
  Rect,
  StoryAction,
  StoryElement,
  StoryPage,
  ValidationIssue,
  Work,
  WorldEntry,
} from "./types";

const ELEMENT_TYPES: ElementType[] = ["chat", "composer", "button", "hotspot", "text", "image", "nav"];

const LIMITS = {
  pages: 12,
  actions: 40,
  worldBook: 30,
  elementsPerPage: 40,
  text: 600,
  label: 60,
  path: 160,
};

export class PatchError extends Error {
  issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(issues.map((i) => `${i.path}: ${i.message}`).join("; "));
    this.issues = issues;
  }
}

function issue(path: string, code: string, message: string): ValidationIssue {
  return { path, code, message };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function checkRect(rect: unknown, path: string): ValidationIssue[] {
  if (!isObject(rect)) return [issue(path, "rect_invalid", "缺少 rect")];
  const out: ValidationIssue[] = [];
  for (const key of ["x", "y", "w", "h"] as const) {
    const v = rect[key];
    if (!isFiniteNumber(v)) out.push(issue(`${path}.${key}`, "rect_invalid", `${key} 必须是数字`));
    else if (v < 0 || v > 100) out.push(issue(`${path}.${key}`, "rect_range", `${key} 必须在 0-100 之间`));
  }
  if (isFiniteNumber(rect.w) && rect.w <= 0) out.push(issue(`${path}.w`, "rect_range", "宽度必须大于 0"));
  if (isFiniteNumber(rect.h) && rect.h <= 0) out.push(issue(`${path}.h`, "rect_range", "高度必须大于 0"));
  if (isFiniteNumber(rect.x) && isFiniteNumber(rect.w) && rect.x + rect.w > 100.5)
    out.push(issue(`${path}.x`, "rect_overflow", "元素超出舞台右边界"));
  if (isFiniteNumber(rect.y) && isFiniteNumber(rect.h) && rect.y + rect.h > 100.5)
    out.push(issue(`${path}.y`, "rect_overflow", "元素超出舞台下边界"));
  return out;
}

export function validateElement(el: unknown, path: string): ValidationIssue[] {
  if (!isObject(el)) return [issue(path, "element_invalid", "元素必须是对象")];
  const out: ValidationIssue[] = [];
  if (typeof el.id !== "string" || !/^[a-z0-9_]{3,40}$/i.test(el.id))
    out.push(issue(`${path}.id`, "id_invalid", "元素 id 需为 3-40 位字母数字下划线"));
  if (typeof el.name !== "string" || !el.name.trim())
    out.push(issue(`${path}.name`, "name_required", "元素需要名称"));
  if (!ELEMENT_TYPES.includes(el.type as ElementType))
    out.push(issue(`${path}.type`, "type_invalid", `元素类型必须是 ${ELEMENT_TYPES.join(" / ")}`));
  out.push(...checkRect(el.rect, `${path}.rect`));
  const props = el.props;
  if (props !== undefined && !isObject(props)) out.push(issue(`${path}.props`, "props_invalid", "props 必须是对象"));
  else if (isObject(props)) {
    if (props.actionId !== undefined && typeof props.actionId !== "string")
      out.push(issue(`${path}.props.actionId`, "action_ref", "actionId 必须是字符串"));
    for (const k of ["label", "text", "placeholder"] as const) {
      const v = props[k];
      if (v !== undefined && typeof v !== "string")
        out.push(issue(`${path}.props.${k}`, "props_invalid", `${k} 必须是字符串`));
    }
    if (typeof props.label === "string" && props.label.length > LIMITS.label)
      out.push(issue(`${path}.props.label`, "too_long", `文案超过 ${LIMITS.label} 字`));
  }
  return out;
}

function validatePage(page: unknown, path: string): ValidationIssue[] {
  if (!isObject(page)) return [issue(path, "page_invalid", "页面必须是对象")];
  const out: ValidationIssue[] = [];
  if (typeof page.id !== "string" || !/^[a-z0-9_]{3,40}$/i.test(page.id))
    out.push(issue(`${path}.id`, "id_invalid", "页面 id 需为 3-40 位字母数字下划线"));
  if (typeof page.name !== "string" || !page.name.trim()) out.push(issue(`${path}.name`, "name_required", "页面需要名称"));
  if (page.kind !== "chat" && page.kind !== "scene")
    out.push(issue(`${path}.kind`, "kind_invalid", "kind 只能是 chat 或 scene"));
  if (!Array.isArray(page.elements)) out.push(issue(`${path}.elements`, "elements_invalid", "elements 必须是数组"));
  return out;
}

function validateAction(action: unknown, path: string): ValidationIssue[] {
  if (!isObject(action)) return [issue(path, "action_invalid", "动作必须是对象")];
  const out: ValidationIssue[] = [];
  if (typeof action.id !== "string" || !/^[a-z0-9_]{3,40}$/i.test(action.id))
    out.push(issue(`${path}.id`, "id_invalid", "动作 id 需为 3-40 位字母数字下划线"));
  if (typeof action.name !== "string" || !action.name.trim()) out.push(issue(`${path}.name`, "name_required", "动作需要名称"));
  if (!Array.isArray(action.effects)) out.push(issue(`${path}.effects`, "effects_invalid", "effects 必须是数组"));
  return out;
}

function validateEntry(entry: unknown, path: string): ValidationIssue[] {
  if (!isObject(entry)) return [issue(path, "entry_invalid", "世界书条目必须是对象")];
  const out: ValidationIssue[] = [];
  if (typeof entry.id !== "string" || !/^[a-z0-9_]{3,40}$/i.test(entry.id))
    out.push(issue(`${path}.id`, "id_invalid", "条目 id 需为 3-40 位字母数字下划线"));
  if (typeof entry.title !== "string" || !entry.title.trim()) out.push(issue(`${path}.title`, "title_required", "条目需要标题"));
  if (!Array.isArray(entry.keys) || entry.keys.length === 0)
    out.push(issue(`${path}.keys`, "keys_required", "至少需要一个触发关键词"));
  else if (entry.keys.some((k) => typeof k !== "string" || !k.trim()))
    out.push(issue(`${path}.keys`, "keys_invalid", "关键词不能为空"));
  if (typeof entry.content !== "string" || !entry.content.trim())
    out.push(issue(`${path}.content`, "content_required", "条目需要内容"));
  return out;
}

export type Segment = string[];

export function splitPath(p: string): Segment {
  return p.split("/").filter(Boolean);
}

function getAt(work: Work, path: string): unknown {
  const seg = splitPath(path);
  let cur: unknown = work;
  for (const s of seg) {
    if (cur === null || typeof cur !== "object") return undefined;
    if (Array.isArray(cur)) {
      // 集合按 id 寻址，而不是按数组下标
      cur = (cur as { id?: string }[]).find((item) => item && item.id === s);
    } else {
      cur = (cur as Record<string, unknown>)[s];
    }
  }
  return cur;
}

function collectionKey(path: string): "pages" | "elements" | "actions" | "worldBook" | null {
  const seg = splitPath(path);
  if (seg.length === 1 && (seg[0] === "pages" || seg[0] === "actions" || seg[0] === "worldBook"))
    return seg[0] as "pages" | "actions" | "worldBook";
  if (seg.length === 3 && seg[0] === "pages" && seg[2] === "elements") return "elements";
  return null;
}

function describePath(work: Work, path: string): string {
  const seg = splitPath(path);
  if (seg[0] === "pages") {
    if (seg[1] && seg[2] === "elements" && seg[3]) {
      const el = work.pages.find((p) => p.id === seg[1])?.elements.find((e) => e.id === seg[3]);
      return `元素「${el?.name ?? seg[3]}」`;
    }
    if (seg[1] && seg[2] === "elements") return `页面「${work.pages.find((p) => p.id === seg[1])?.name ?? seg[1]}」的元素`;
    if (seg[1]) return `页面「${work.pages.find((p) => p.id === seg[1])?.name ?? seg[1]}」`;
    return "页面集合";
  }
  if (seg[0] === "actions") {
    if (seg[1]) return `动作「${work.actions.find((a) => a.id === seg[1])?.name ?? seg[1]}」`;
    return "动作集合";
  }
  if (seg[0] === "worldBook") {
    if (seg[1]) return `世界书「${work.worldBook.find((w) => w.id === seg[1])?.title ?? seg[1]}」`;
    return "世界书";
  }
  if (seg[0] === "character") return "角色设定";
  if (seg[0] === "opening") return "开场";
  if (seg[0] === "settings") return "作品设置";
  return path;
}

function rectSummary(rect: unknown): string {
  if (!isObject(rect)) return "?";
  return `x${rect.x} y${rect.y} ${rect.w}×${rect.h}`;
}

function summarize(work: Work, op: PatchOp, before: unknown, after: unknown): Change["summary"] {
  const seg = splitPath(op.path);
  const b = isObject(before) ? before : undefined;
  const a = isObject(after) ? after : undefined;
  const pageName = (id: string) => work.pages.find((p) => p.id === id)?.name ?? id;

  if (op.op === "add") {
    if (seg[0] === "pages" && seg.length === 1) return `新增页面「${String(a?.name ?? "")}」`;
    if (seg[0] === "pages" && seg[2] === "elements") return `新增元素「${String(a?.name ?? "")}」到「${pageName(seg[1])}」`;
    if (seg[0] === "actions") return `新增动作「${String(a?.name ?? "")}」`;
    if (seg[0] === "worldBook") return `新增世界书条目「${String(a?.title ?? "")}」`;
    return `新增 ${op.path}`;
  }
  if (op.op === "remove") {
    if (seg[0] === "pages" && seg.length === 2) return `删除页面「${String(b?.name ?? seg[1])}」`;
    if (seg[0] === "pages" && seg[2] === "elements") return `删除元素「${String(b?.name ?? seg[3])}」`;
    if (seg[0] === "actions") return `删除动作「${String(b?.name ?? seg[1])}」`;
    if (seg[0] === "worldBook") return `删除世界书条目「${String(b?.title ?? seg[1])}」`;
    return `删除 ${op.path}`;
  }

  const where = describePath(work, op.path);
  if (b && a) {
    const changed: string[] = [];
    const value = isObject(op.value) ? op.value : {};
    for (const key of Object.keys(value)) {
      const prev = b[key];
      const next = a[key];
      if (key === "rect") changed.push(`位置 ${rectSummary(prev)} → ${rectSummary(next)}`);
      else if (key === "props" && isObject(prev) && isObject(next)) {
        const diffs: string[] = [];
        if (prev.actionId !== next.actionId) diffs.push(`动作 ${String(prev.actionId ?? "无")} → ${String(next.actionId ?? "无")}`);
        if (prev.label !== next.label) diffs.push(`文案「${String(prev.label ?? "")}」→「${String(next.label ?? "")}」`);
        if (prev.text !== next.text) diffs.push(`文字「${String(prev.text ?? "")}」→「${String(next.text ?? "")}」`);
        if (prev.tone !== next.tone) diffs.push(`样式 ${String(prev.tone ?? "-")} → ${String(next.tone ?? "-")}`);
        changed.push(diffs.join("，") || "交互属性");
      } else if (typeof next === "string") changed.push(`${key} 「${String(prev ?? "")}」→「${next}」`);
      else changed.push(key);
    }
    return `更新${where}：${changed.join("，") || "无字段变化"}`;
  }
  return `更新${where}`;
}

/**
 * 在作品副本上顺序执行 patch。
 * 任一操作失败则整批不生效（原子性），返回 issues 供 UI 展示「为什么不能应用」。
 */
export function applyPatch(work: Work, ops: PatchOp[]): {
  work: Work;
  changes: Change[];
  issues: ValidationIssue[];
} {
  if (!Array.isArray(ops) || ops.length === 0)
    return { work, changes: [], issues: [issue("$", "empty_patch", "没有可应用的改动")] };

  const draft = structuredClone(work);
  const issues: ValidationIssue[] = [];
  const changes: Change[] = [];

  for (const op of ops) {
    if (!op || typeof op !== "object" || !("op" in op) || !("path" in op)) {
      issues.push(issue("$", "op_invalid", "操作格式不正确"));
      continue;
    }
    const path = String(op.path);
    if (path.length > LIMITS.path) {
      issues.push(issue(path, "path_invalid", "路径过长"));
      continue;
    }
    const before = getAt(draft, path);

    if (op.op === "add") {
      const coll = collectionKey(path);
      if (!coll) {
        issues.push(issue(path, "path_not_addable", `不支持向 ${path} 新增`));
        continue;
      }
      const seg = splitPath(path);
      const arr =
        coll === "elements"
          ? (getAt(draft, `pages/${seg[1]}/elements`) as unknown[])
          : (getAt(draft, coll) as unknown[]);
      if (!Array.isArray(arr)) {
        issues.push(issue(path, "collection_missing", `${path} 不存在`));
        continue;
      }
      const value = op.value as Record<string, unknown>;
      if (!isObject(value) || typeof value.id !== "string") {
        issues.push(issue(path, "value_invalid", "新增对象必须带 id"));
        continue;
      }
      if (arr.some((x) => isObject(x) && x.id === value.id)) {
        issues.push(issue(`${path}/${value.id}`, "id_duplicate", `id ${value.id} 已存在`));
        continue;
      }
      let local: ValidationIssue[] = [];
      if (coll === "pages") local = validatePage(value, path);
      else if (coll === "elements") local = validateElement(value, path);
      else if (coll === "actions") local = validateAction(value, path);
      else local = validateEntry(value, path);
      if (local.length) {
        issues.push(...local);
        continue;
      }
      arr.push(structuredClone(value));
      changes.push({ path: `${path}/${value.id}`, kind: "add", summary: summarize(draft, op, before, value), after: value });
      continue;
    }

    if (op.op === "remove") {
      const seg = splitPath(path);
      if (seg.length === 1) {
        issues.push(issue(path, "path_not_removable", `不能删除整个 ${path}`));
        continue;
      }
      const coll = seg[0];
      if (coll === "pages" && seg.length === 2) {
        const idx = draft.pages.findIndex((p) => p.id === seg[1]);
        if (idx < 0) {
          issues.push(issue(path, "not_found", `页面 ${seg[1]} 不存在`));
          continue;
        }
        const removed = draft.pages.splice(idx, 1)[0];
        changes.push({ path, kind: "remove", summary: summarize(draft, op, removed, undefined), before: removed });
        continue;
      }
      if (coll === "actions" && seg.length === 2) {
        const idx = draft.actions.findIndex((a) => a.id === seg[1]);
        if (idx < 0) {
          issues.push(issue(path, "not_found", `动作 ${seg[1]} 不存在`));
          continue;
        }
        const removed = draft.actions.splice(idx, 1)[0];
        changes.push({ path, kind: "remove", summary: summarize(draft, op, removed, undefined), before: removed });
        continue;
      }
      if (coll === "worldBook" && seg.length === 2) {
        const idx = draft.worldBook.findIndex((w) => w.id === seg[1]);
        if (idx < 0) {
          issues.push(issue(path, "not_found", `世界书条目 ${seg[1]} 不存在`));
          continue;
        }
        const removed = draft.worldBook.splice(idx, 1)[0];
        changes.push({ path, kind: "remove", summary: summarize(draft, op, removed, undefined), before: removed });
        continue;
      }
      if (coll === "pages" && seg.length === 4 && seg[2] === "elements") {
        const page = draft.pages.find((p) => p.id === seg[1]);
        if (!page) {
          issues.push(issue(path, "not_found", `页面 ${seg[1]} 不存在`));
          continue;
        }
        const idx = page.elements.findIndex((e) => e.id === seg[3]);
        if (idx < 0) {
          issues.push(issue(path, "not_found", `元素 ${seg[3]} 不存在`));
          continue;
        }
        const removed = page.elements.splice(idx, 1)[0];
        changes.push({ path, kind: "remove", summary: summarize(draft, op, removed, undefined), before: removed });
        continue;
      }
      issues.push(issue(path, "path_not_removable", `不支持删除 ${path}`));
      continue;
    }

    if (op.op === "update") {
      if (before === undefined || before === null || typeof before !== "object") {
        issues.push(issue(path, "not_found", `${path} 不存在，无法更新`));
        continue;
      }
      if (!isObject(op.value)) {
        issues.push(issue(path, "value_invalid", "update 的 value 必须是对象"));
        continue;
      }
      const patchValue = { ...op.value };
      if ("id" in patchValue) {
        issues.push(issue(path, "id_immutable", "不允许修改 id"));
        delete patchValue.id;
      }
      const prev = structuredClone(before);
      Object.assign(before as Record<string, unknown>, structuredClone(patchValue));
      changes.push({
        path,
        kind: "update",
        summary: summarize(draft, op, prev, before),
        before: prev,
        after: structuredClone(before),
      });
      continue;
    }

    issues.push(issue(path, "op_unknown", `未知操作 ${String((op as { op?: string }).op)}`));
  }

  if (issues.length) return { work, changes: [], issues };

  issues.push(...validateWork(draft));
  if (issues.length) return { work, changes: [], issues };

  return { work: draft, changes, issues: [] };
}

/** 整体一致性校验：引用完整性、数量上限。 */
export function validateWork(work: Work): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  if (work.pages.length === 0) out.push(issue("pages", "empty", "作品至少需要一个页面"));
  if (work.pages.length > LIMITS.pages) out.push(issue("pages", "too_many", `页面数量上限 ${LIMITS.pages}`));
  if (work.actions.length > LIMITS.actions) out.push(issue("actions", "too_many", `动作数量上限 ${LIMITS.actions}`));
  if (work.worldBook.length > LIMITS.worldBook)
    out.push(issue("worldBook", "too_many", `世界书数量上限 ${LIMITS.worldBook}`));

  const pageIds = new Set<string>();
  for (const page of work.pages) {
    if (pageIds.has(page.id)) out.push(issue(`pages/${page.id}`, "id_duplicate", "页面 id 重复"));
    pageIds.add(page.id);
    if (page.elements.length > LIMITS.elementsPerPage)
      out.push(issue(`pages/${page.id}/elements`, "too_many", `单页元素上限 ${LIMITS.elementsPerPage}`));
    for (const el of page.elements as StoryElement[]) {
      out.push(...validateElement(el, `pages/${page.id}/elements/${el.id}`));
      if (el.props?.actionId && !work.actions.some((a) => a.id === el.props.actionId))
        out.push(
          issue(
            `pages/${page.id}/elements/${el.id}`,
            "action_missing",
            `元素「${el.name}」引用了不存在的动作 ${el.props.actionId}`,
          ),
        );
      if (el.type === "chat" && page.kind !== "chat")
        out.push(issue(`pages/${page.id}/elements/${el.id}`, "element_mismatch", "消息列表只能放在私信页"));
    }
  }

  if (!pageIds.has(work.settings.startPageId))
    out.push(issue("settings/startPageId", "page_missing", "开场页不存在"));

  const actionIds = new Set<string>();
  for (const action of work.actions as StoryAction[]) {
    if (actionIds.has(action.id)) out.push(issue(`actions/${action.id}`, "id_duplicate", "动作 id 重复"));
    actionIds.add(action.id);
    for (const [i, ef] of action.effects.entries()) {
      if (!ef || typeof ef !== "object") {
        out.push(issue(`actions/${action.id}/effects/${i}`, "effect_invalid", "effect 格式不正确"));
        continue;
      }
      if (ef.type === "navigate" && !pageIds.has(ef.pageId))
        out.push(
          issue(`actions/${action.id}/effects/${i}`, "page_missing", `动作「${action.name}」跳转到不存在的页面 ${ef.pageId}`),
        );
      if (ef.type === "addMessage" && (typeof ef.text !== "string" || !ef.text.trim()))
        out.push(issue(`actions/${action.id}/effects/${i}`, "text_required", "消息内容不能为空"));
      if (ef.type === "addMessage" && ef.text.length > LIMITS.text)
        out.push(issue(`actions/${action.id}/effects/${i}`, "too_long", `消息超过 ${LIMITS.text} 字`));
    }
  }

  const entryIds = new Set<string>();
  for (const entry of work.worldBook as WorldEntry[]) {
    if (entryIds.has(entry.id)) out.push(issue(`worldBook/${entry.id}`, "id_duplicate", "条目 id 重复"));
    entryIds.add(entry.id);
    if (typeof entry.content === "string" && entry.content.length > LIMITS.text)
      out.push(issue(`worldBook/${entry.id}/content`, "too_long", `条目内容超过 ${LIMITS.text} 字`));
  }

  return out;
}

export function assertValid(work: Work): void {
  const issues = validateWork(work);
  if (issues.length) throw new PatchError(issues);
}
