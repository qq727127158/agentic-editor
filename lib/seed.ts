import type { Work } from "./types";

const now = () => new Date().toISOString();

/**
 * 初始作品：只有「私信」一页。
 * 客厅、从私信进入客厅的入口、以及后续的世界书条目都由 AI 助手通过 patch 加上去，
 * 这样演示链路里「改之前」和「改之后」是同一份数据。
 */
export function createSeedWork(): Work {
  return {
    id: "work_roommate",
    title: "我的合租室友是主播",
    logline: "凌晨一点，隔壁的补光灯灭了。你和她的故事，从一条私信开始。",
    character: {
      id: "char_xiaoman",
      name: "林小满",
      avatar: "🎧",
      portrait: "/avatar-xiaoman.svg",
      persona:
        "24 岁，夜班游戏主播，和你合租一套两居室。说话直、爱吐槽、嘴硬心软。白天补觉，晚上开播，最怕被人看见自己认真的一面。",
      speakingStyle:
        "短句、口语化，常用「哎呀」「真的是」。不用书面语，不堆表情，最多一个语气词。被关心时会转移话题。",
    },
    opening: {
      narration: "合租第三周，凌晨一点零七分。隔壁的补光灯终于灭了，你听见她踢掉拖鞋的声音。",
      firstMessage: "还没睡？我下播了。厨房那盒夜宵……是你给我留的吧？",
    },
    pages: [
      {
        id: "page_chat",
        name: "私信 · 深夜",
        kind: "chat",
        theme: { bg: "#0e1017", accent: "#7c5cff", bubble: "#1b1e2b" },
        elements: [
          {
            id: "el_chat_thread",
            type: "chat",
            name: "消息列表",
            rect: { x: 6, y: 4, w: 88, h: 62 },
            props: {},
          },
          {
            id: "el_knock_btn",
            type: "button",
            name: "敲敲墙",
            rect: { x: 6, y: 68, w: 42, h: 8 },
            props: { label: "敲敲墙", actionId: "act_knock", tone: "soft" },
          },
          {
            id: "el_composer",
            type: "composer",
            name: "输入框",
            rect: { x: 6, y: 80, w: 88, h: 10 },
            props: { placeholder: "回她一句…" },
          },
        ],
      },
    ],
    actions: [
      {
        id: "act_knock",
        name: "敲敲墙",
        description: "隔着墙敲两下，提醒她小声一点。",
        effects: [
          { type: "addMessage", from: "system", text: "你抬手在墙上敲了两下。" },
          { type: "addMessage", from: "character", text: "哎呀，吵到你了？我戴耳机了，真的。" },
          { type: "setFlag", flag: "knocked_wall", value: true },
        ],
      },
    ],
    worldBook: [
      {
        id: "wb_stream",
        title: "她的直播作息",
        keys: ["直播", "下播", "开播", "熬夜"],
        content:
          "小满每天 23:00 开播，01:30 左右下播。下播后半小时内不太想说话，但被投喂会明显高兴。她从不主动说自己累。",
        enabled: true,
        requireFlags: [],
        excludeFlags: [],
        priority: 50,
      },
      {
        id: "wb_kitchen",
        title: "合租厨房守则",
        keys: ["夜宵", "厨房", "吃", "饿"],
        content: "你们约定：谁先到家谁买夜宵，放在冰箱第二层。她嘴硬，会说「我不饿」，但每次都吃。",
        enabled: true,
        requireFlags: [],
        excludeFlags: [],
        priority: 40,
      },
    ],
    settings: { startPageId: "page_chat", modelHint: "deepseek-chat" },
    revision: 1,
    updatedAt: now(),
  };
}

export function newVersionLabel(n: number, instruction?: string): string {
  const stamp = `v${n}`;
  if (!instruction) return `${stamp} · 手动保存`;
  const rules: [RegExp, string][] = [
    [/世界书|条目|设定/, "新增世界书条目"],
    [/热区|桌面|移到|挪到/, "按钮改热区"],
    [/客厅|场景/, "增加客厅"],
    [/失败|报错/, "失败恢复"],
  ];
  for (const [re, label] of rules) if (re.test(instruction)) return `${stamp} · ${label}`;
  const short = instruction.length > 16 ? `${instruction.slice(0, 16)}…` : instruction;
  return `${stamp} · ${short}`;
}
