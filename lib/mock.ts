import type {
  Message,
  PatchOp,
  SessionState,
  StoryAction,
  StoryPage,
  Work,
  WorldEntry,
  WorldHit,
} from "./types";

export interface ProposeResult {
  operations: PatchOp[];
  rationale: string;
  provider: string;
}

const LIVING_PAGE: StoryPage = {
  id: "page_living",
  name: "客厅 · 凌晨",
  kind: "scene",
  theme: {
    bg: "#12101a",
    accent: "#ffb86b",
    bubble: "#241a2b",
    stage: "radial-gradient(120% 80% at 78% 8%, rgba(255,184,107,.16) 0%, transparent 55%), linear-gradient(160deg,#171122 0%,#241a2b 55%,#33221f 100%)",
  },
  elements: [
    {
      id: "el_living_stage",
      type: "image",
      name: "客厅背景",
      rect: { x: 0, y: 0, w: 100, h: 100 },
      props: { text: "客厅", tone: "stage" },
    },
    {
      id: "el_window",
      type: "text",
      name: "窗",
      rect: { x: 62, y: 10, w: 30, h: 13 },
      props: { text: "02:14 · 窗外", icon: "🌙", tone: "object", fontSize: 11 },
    },
    {
      id: "el_sofa",
      type: "text",
      name: "沙发",
      rect: { x: 6, y: 36, w: 34, h: 16 },
      props: { text: "沙发", icon: "🛋️", tone: "object", fontSize: 13 },
    },
    {
      id: "el_table",
      type: "text",
      name: "茶几",
      rect: { x: 26, y: 54, w: 46, h: 16 },
      props: { text: "茶几", icon: "🍜", tone: "object", fontSize: 13 },
    },
    {
      id: "el_snack_btn",
      type: "button",
      name: "放下夜宵",
      rect: { x: 26, y: 74, w: 48, h: 8 },
      props: { label: "把夜宵放下", actionId: "act_place_snack", tone: "primary" },
    },
    {
      id: "el_back",
      type: "nav",
      name: "返回私信",
      rect: { x: 6, y: 6, w: 26, h: 7 },
      props: { label: "← 回私信", actionId: "act_back_chat", tone: "ghost" },
    },
  ],
};

const ACTIONS: StoryAction[] = [
  {
    id: "act_enter_living",
    name: "去客厅",
    description: "从私信进入客厅，标记玩家到过客厅。",
    effects: [
      { type: "navigate", pageId: "page_living" },
      { type: "setFlag", flag: "visited_living_room", value: true },
      { type: "addMessage", from: "system", text: "你推开客厅的门，补光灯的余温还留在沙发上。" },
    ],
  },
  {
    id: "act_place_snack",
    name: "把夜宵放下",
    description: "把夜宵放在茶几上，并让小满看见。",
    effects: [
      { type: "setFlag", flag: "placed_late_snack", value: true },
      { type: "addItem", item: "关东煮" },
      { type: "addMessage", from: "system", text: "你把还温着的关东煮放在茶几上。" },
      { type: "addMessage", from: "character", text: "……你放桌上啦？等我一下，马上来。" },
    ],
  },
  {
    id: "act_back_chat",
    name: "回到私信",
    description: "回到房间继续聊天。",
    effects: [
      { type: "navigate", pageId: "page_chat" },
      { type: "addMessage", from: "system", text: "你回到房间，手机屏幕还亮着。" },
    ],
  },
];

const ENTRANCE_ELEMENT = {
  id: "el_go_living",
  type: "button" as const,
  name: "去客厅",
  rect: { x: 52, y: 68, w: 42, h: 8 },
  props: { label: "去客厅看看", actionId: "act_enter_living", tone: "primary" },
};

const HOTSPOT_ELEMENT = {
  id: "el_snack_hotspot",
  type: "hotspot" as const,
  name: "夜宵热区",
  rect: { x: 30, y: 55, w: 38, h: 13 },
  props: { label: "茶几上的夜宵", actionId: "act_place_snack", hint: "点一下桌面" },
};

const WORLD_ENTRY: WorldEntry = {
  id: "wb_night_snack",
  title: "茶几上的那盒夜宵",
  keys: ["夜宵", "宵夜", "饿", "吃"],
  content:
    "那盒关东煮是玩家从楼下便利店买的。小满其实看见了，但她不会直接道谢，只会绕着这件事说别的。",
  enabled: true,
  requireFlags: ["placed_late_snack"],
  excludeFlags: [],
  priority: 90,
};

/** 没有模型密钥时的离线演示引擎：覆盖作业要求的三条演示指令 + 一次失败演示。 */
export function mockPropose(work: Work, instruction: string): ProposeResult {
  const text = instruction.toLowerCase();
  const provider = "mock";

  if (/失败|报错|不存在/.test(text)) {
    return {
      provider: "mock",
      rationale: "故意引用一个不存在的动作，用来演示校验失败与恢复。",
      operations: [
        {
          op: "update",
          path: "pages/page_chat/elements/el_go_living",
          value: { props: { actionId: "act_does_not_exist" } },
        },
      ],
    };
  }

  if (/世界书|条目|设定|知识/.test(text)) {
    const exists = work.worldBook.some((w) => w.id === WORLD_ENTRY.id);
    return {
      provider,
      rationale: exists
        ? "该世界书条目已存在，本次不重复新增。"
        : "新增一条带前置条件的夜宵条目：只有玩家在客厅放下夜宵后才会命中。",
      operations: exists ? [] : [{ op: "add", path: "worldBook", value: WORLD_ENTRY }],
    };
  }

  if (/热区|桌面|移到|挪到|按钮改成|改到/.test(text)) {
    const page = work.pages.find((p) => p.id === "page_living");
    const hasButton = page?.elements.some((e) => e.id === "el_snack_btn");
    const hasHotspot = page?.elements.some((e) => e.id === "el_snack_hotspot");
    if (!page) {
      return { provider, rationale: "还没有客厅场景，先把客厅加上再说。", operations: [] };
    }
    if (hasHotspot) {
      return { provider, rationale: "夜宵已经是桌面热区了，本次无需改动。", operations: [] };
    }
    const ops: PatchOp[] = [];
    if (hasButton) ops.push({ op: "remove", path: "pages/page_living/elements/el_snack_btn" });
    ops.push({ op: "add", path: "pages/page_living/elements", value: HOTSPOT_ELEMENT });
    return {
      provider,
      rationale: "把「把夜宵放下」从底部按钮换成茶几上的热区，继续复用同一个动作 act_place_snack。",
      operations: ops,
    };
  }

  if (/客厅|场景|房间|入口/.test(text)) {
    const hasPage = work.pages.some((p) => p.id === "page_living");
    const chat = work.pages.find((p) => p.id === "page_chat");
    const hasEntrance = chat?.elements.some((e) => e.id === "el_go_living");
    if (hasPage && hasEntrance) {
      return { provider, rationale: "客厅和入口都已经存在，本次无需改动。", operations: [] };
    }
    const ops: PatchOp[] = [];
    const missingActions = ACTIONS.filter((a) => !work.actions.some((x) => x.id === a.id));
    for (const a of missingActions) ops.push({ op: "add", path: "actions", value: a });
    if (!hasPage) ops.push({ op: "add", path: "pages", value: LIVING_PAGE });
    if (!hasEntrance) ops.push({ op: "add", path: "pages/page_chat/elements", value: ENTRANCE_ELEMENT });
    return {
      provider,
      rationale: "新增一个可交互的客厅场景，并在私信页加一个进入客厅的入口，玩家放下夜宵后回到私信能看到结果。",
      operations: ops,
    };
  }

  return {
    provider,
    rationale:
      "离线演示引擎只认识「客厅」「热区」「世界书」「演示失败」几类指令。配置 DEEPSEEK_API_KEY 后可自由发挥。",
    operations: [],
  };
}

export function mockReply(
  work: Work,
  userText: string,
  hits: WorldHit[],
  state: SessionState,
  history: Message[],
  index: number,
): string {
  const injected = hits.filter((h) => h.status === "injected").map((h) => h.title);
  const pick = (arr: string[]) => arr[index % arr.length];

  if (/夜宵|宵夜|吃|饿/.test(userText)) {
    if (state.flags.placed_late_snack) {
      return pick([
        "看到了看到了，茶几上那盒。……我打完这把就出来，别先吃啊。",
        "你放桌上我又不是没看见。等我两分钟，真的。",
      ]);
    }
    return pick(["哎呀我不饿。……不过你买都买了，放那儿吧。", "谁说我要吃了，我就是问问。"]);
  }
  if (/直播|下播|开播|播得/.test(userText)) {
    return pick(["今天打得一般，别问。", "下播了就是下播了，战绩不重要。"]);
  }
  if (/客厅|出来|过来/.test(userText)) {
    return pick(["客厅乱是乱了点，你别开大灯啊。", "我马上出来，你先坐。"]);
  }
  if (/睡|晚安|休息/.test(userText)) {
    return pick(["你先睡吧，我还得收拾一下设备。", "嗯，晚安。门我给你留着。"]);
  }
  if (injected.length) {
    return pick(["……你怎么知道这个的。算了，别说了。", "这事儿说来话长，明天再讲。"]);
  }
  return pick(["嗯……这么晚还不睡？", "我在呢，你说。"]);
}
