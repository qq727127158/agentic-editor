import assert from "node:assert/strict";
import test from "node:test";
import { applyPatch } from "../lib/patch.ts";
import { createSeedWork } from "../lib/seed.ts";

const seed = () => createSeedWork();

test("同一批 patch 里新增页面 + 元素 + 动作可以通过校验", () => {
  const work = seed();
  const res = applyPatch(work, [
    { op: "add", path: "actions", value: { id: "act_go", name: "去阳台", description: "", effects: [{ type: "navigate", pageId: "page_balcony" }] } },
    {
      op: "add",
      path: "pages",
      value: {
        id: "page_balcony",
        name: "阳台",
        kind: "scene",
        theme: { bg: "#000", accent: "#fff", bubble: "#111" },
        elements: [{ id: "el_back", type: "nav", name: "返回", rect: { x: 6, y: 6, w: 24, h: 7 }, props: { label: "返回", actionId: "act_go" } }],
      },
    },
  ]);
  assert.deepEqual(res.issues, []);
  assert.equal(res.work.pages.length, 2);
  assert.equal(res.changes.length, 2);
});

test("元素引用不存在的动作时整批不生效", () => {
  const work = seed();
  const res = applyPatch(work, [
    { op: "update", path: "pages/page_chat/elements/el_knock_btn", value: { props: { actionId: "act_missing" } } },
  ]);
  assert.equal(res.work, work);
  assert.ok(res.issues.some((i) => i.code === "action_missing"));
});

test("删除仍被元素引用的动作会被引用校验拦住", () => {
  const work = seed();
  const res = applyPatch(work, [{ op: "remove", path: "actions/act_knock" }]);
  assert.ok(res.issues.some((i) => i.code === "action_missing"));
});

test("坐标越界被拒绝", () => {
  const work = seed();
  const res = applyPatch(work, [
    { op: "update", path: "pages/page_chat/elements/el_knock_btn", value: { rect: { x: 80, y: 68, w: 42, h: 8 } } },
  ]);
  assert.ok(res.issues.some((i) => i.code === "rect_overflow"));
});

test("重复 id 与不存在的路径都会报错", () => {
  const work = seed();
  const dup = applyPatch(work, [
    { op: "add", path: "actions", value: { id: "act_knock", name: "重复", description: "", effects: [] } },
  ]);
  assert.ok(dup.issues.some((i) => i.code === "id_duplicate"));

  const missing = applyPatch(work, [{ op: "remove", path: "pages/page_nope" }]);
  assert.ok(missing.issues.some((i) => i.code === "not_found"));
});
