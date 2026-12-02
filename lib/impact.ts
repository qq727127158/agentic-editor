import type { PatchOp, Work } from "./types";

export interface Impact {
  pageIds: string[];
  elements: { pageId: string; elementId: string }[];
  actionIds: string[];
  entryIds: string[];
  other: string[];
}

/** 从 patch 路径推导这次改动影响到的对象，用于画布高亮和“影响范围”摘要。 */
export function analyzeImpact(work: Work, ops: PatchOp[]): Impact {
  const pageIds = new Set<string>();
  const elements = new Map<string, { pageId: string; elementId: string }>();
  const actionIds = new Set<string>();
  const entryIds = new Set<string>();
  const other = new Set<string>();

  const addElement = (pageId: string, elementId: string) => elements.set(`${pageId}/${elementId}`, { pageId, elementId });

  for (const op of ops) {
    const seg = String(op.path).split("/").filter(Boolean);
    const value = "value" in op && op.value && typeof op.value === "object" ? (op.value as { id?: string }) : undefined;

    if (seg[0] === "pages") {
      if (seg.length === 1 && op.op === "add" && value?.id) pageIds.add(value.id);
      else if (seg[1]) {
        pageIds.add(seg[1]);
        if (seg[2] === "elements") {
          if (seg[3]) addElement(seg[1], seg[3]);
          else if (op.op === "add" && value?.id) addElement(seg[1], value.id);
        }
      }
    } else if (seg[0] === "actions") {
      if (seg[1]) actionIds.add(seg[1]);
      else if (op.op === "add" && value?.id) actionIds.add(value.id);
    } else if (seg[0] === "worldBook") {
      if (seg[1]) entryIds.add(seg[1]);
      else if (op.op === "add" && value?.id) entryIds.add(value.id);
    } else if (seg[0]) {
      other.add(seg[0]);
    }
  }

  // 改动动作时，顺便把引用它的元素也标出来
  for (const actionId of actionIds) {
    for (const page of work.pages) {
      for (const el of page.elements) {
        if (el.props?.actionId === actionId) addElement(page.id, el.id);
      }
    }
  }

  return {
    pageIds: [...pageIds],
    elements: [...elements.values()],
    actionIds: [...actionIds],
    entryIds: [...entryIds],
    other: [...other],
  };
}

export function impactSummary(impact: Impact): string {
  const parts: string[] = [];
  if (impact.pageIds.length) parts.push(`${impact.pageIds.length} 个页面`);
  if (impact.elements.length) parts.push(`${impact.elements.length} 个元素`);
  if (impact.actionIds.length) parts.push(`${impact.actionIds.length} 个动作`);
  if (impact.entryIds.length) parts.push(`${impact.entryIds.length} 条世界书`);
  if (impact.other.length) parts.push(`${impact.other.length} 处设定`);
  return parts.length ? parts.join(" · ") : "无影响对象";
}
