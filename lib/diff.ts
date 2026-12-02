import type { PatchOp, Work } from "./types";

/** 把「编辑器里的本地草稿」对比「服务器上的作品」，生成最小 update/add/remove 操作。 */
export function diffToOps(base: Work, draft: Work): PatchOp[] {
  const ops: PatchOp[] = [];

  for (const page of draft.pages) {
    const b = base.pages.find((p) => p.id === page.id);
    if (!b) {
      ops.push({ op: "add", path: "pages", value: page as unknown as Record<string, unknown> });
      continue;
    }
    const pageValue: Record<string, unknown> = {};
    if (b.name !== page.name) pageValue.name = page.name;
    if (JSON.stringify(b.theme) !== JSON.stringify(page.theme)) pageValue.theme = page.theme;
    if (Object.keys(pageValue).length) ops.push({ op: "update", path: `pages/${page.id}`, value: pageValue });

    for (const el of page.elements) {
      const be = b.elements.find((e) => e.id === el.id);
      if (!be) {
        ops.push({ op: "add", path: `pages/${page.id}/elements`, value: el as unknown as Record<string, unknown> });
        continue;
      }
      const value: Record<string, unknown> = {};
      if (be.type !== el.type) value.type = el.type;
      if (be.name !== el.name) value.name = el.name;
      if (JSON.stringify(be.rect) !== JSON.stringify(el.rect)) value.rect = el.rect;
      if (JSON.stringify(be.props) !== JSON.stringify(el.props)) value.props = el.props;
      if (Object.keys(value).length) ops.push({ op: "update", path: `pages/${page.id}/elements/${el.id}`, value });
    }
    for (const be of b.elements) {
      if (!page.elements.some((e) => e.id === be.id))
        ops.push({ op: "remove", path: `pages/${page.id}/elements/${be.id}` });
    }
  }
  for (const b of base.pages) {
    if (!draft.pages.some((p) => p.id === b.id)) ops.push({ op: "remove", path: `pages/${b.id}` });
  }

  for (const entry of draft.worldBook) {
    const b = base.worldBook.find((w) => w.id === entry.id);
    if (!b) {
      ops.push({ op: "add", path: "worldBook", value: entry as unknown as Record<string, unknown> });
      continue;
    }
    if (JSON.stringify(b) !== JSON.stringify(entry))
      ops.push({ op: "update", path: `worldBook/${entry.id}`, value: entry as unknown as Record<string, unknown> });
  }
  for (const b of base.worldBook) {
    if (!draft.worldBook.some((w) => w.id === b.id)) ops.push({ op: "remove", path: `worldBook/${b.id}` });
  }

  for (const action of draft.actions) {
    const b = base.actions.find((a) => a.id === action.id);
    if (!b) {
      ops.push({ op: "add", path: "actions", value: action as unknown as Record<string, unknown> });
      continue;
    }
    if (JSON.stringify(b) !== JSON.stringify(action))
      ops.push({ op: "update", path: `actions/${action.id}`, value: action as unknown as Record<string, unknown> });
  }
  for (const b of base.actions) {
    if (!draft.actions.some((a) => a.id === b.id)) ops.push({ op: "remove", path: `actions/${b.id}` });
  }

  if (JSON.stringify(base.character) !== JSON.stringify(draft.character))
    ops.push({ op: "update", path: "character", value: draft.character as unknown as Record<string, unknown> });
  if (JSON.stringify(base.opening) !== JSON.stringify(draft.opening))
    ops.push({ op: "update", path: "opening", value: draft.opening as unknown as Record<string, unknown> });

  return ops;
}
