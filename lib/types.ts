// 作品的核心数据模型 —— 编辑器、AI 助手、玩家运行时共用这一份定义。

export type PageKind = "chat" | "scene";

export type ElementType =
  | "chat" // 消息列表
  | "composer" // 输入框
  | "button" // 普通按钮
  | "hotspot" // 场景热区（透明可点区域）
  | "text" // 装饰文本
  | "image" // 背景 / 图片占位
  | "nav"; // 返回等导航入口

export interface Rect {
  /** 相对舞台的百分比，0-100 */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ElementProps {
  label?: string;
  text?: string;
  placeholder?: string;
  actionId?: string;
  tone?: "primary" | "ghost" | "danger" | "soft" | "stage" | "object";
  align?: "left" | "center" | "right";
  fontSize?: number;
  hint?: string;
  [key: string]: unknown;
}

export interface StoryElement {
  id: string;
  type: ElementType;
  name: string;
  rect: Rect;
  props: ElementProps;
}

export interface PageTheme {
  bg: string;
  accent: string;
  bubble: string;
  stage?: string;
}

export interface StoryPage {
  id: string;
  name: string;
  kind: PageKind;
  theme: PageTheme;
  elements: StoryElement[];
}

export type Effect =
  | { type: "setFlag"; flag: string; value: boolean }
  | { type: "setVar"; key: string; value: string | number }
  | { type: "addMessage"; from: "character" | "system"; text: string }
  | { type: "navigate"; pageId: string }
  | { type: "addItem"; item: string };

export interface StoryAction {
  id: string;
  name: string;
  description: string;
  effects: Effect[];
}

export interface WorldEntry {
  id: string;
  title: string;
  /** 关键词命中：用户本轮输入包含任意一个即算命中 */
  keys: string[];
  content: string;
  enabled: boolean;
  /** 必须全部为 true 的 flag */
  requireFlags: string[];
  /** 任意一个为 true 则排除 */
  excludeFlags: string[];
  priority: number;
}

export interface Character {
  id: string;
  name: string;
  /** emoji 兜底 */
  avatar: string;
  /** 拟人头像（本地资源路径），优先于 emoji */
  portrait?: string;
  persona: string;
  speakingStyle: string;
}

export interface Work {
  id: string;
  title: string;
  logline: string;
  character: Character;
  opening: { narration: string; firstMessage: string };
  pages: StoryPage[];
  actions: StoryAction[];
  worldBook: WorldEntry[];
  settings: { startPageId: string; modelHint?: string };
  revision: number;
  updatedAt: string;
}

export interface Version {
  id: string;
  workId: string;
  label: string;
  revision: number;
  createdAt: string;
  snapshot: Work;
}

/* ---------------- 编辑操作（patch） ---------------- */

export type PatchOp =
  | { op: "add"; path: string; value: unknown }
  | { op: "update"; path: string; value: Record<string, unknown> }
  | { op: "remove"; path: string };

export interface Change {
  path: string;
  kind: "add" | "update" | "remove";
  summary: string;
  before?: unknown;
  after?: unknown;
}

export interface ValidationIssue {
  path: string;
  code: string;
  message: string;
}

export interface Proposal {
  id: string;
  workId: string;
  instruction: string;
  baseRevision: number;
  status: "pending" | "applied" | "rejected";
  rationale: string;
  operations: PatchOp[];
  changes: Change[];
  issues: ValidationIssue[];
  provider: string;
  createdAt: string;
}

/* ---------------- 运行时 ---------------- */

export interface SessionState {
  flags: Record<string, boolean>;
  vars: Record<string, string | number>;
  items: string[];
  currentPageId: string;
}

export interface Message {
  id: string;
  role: "character" | "user" | "system";
  text: string;
  createdAt: string;
}

export interface WorldHit {
  entryId: string;
  title: string;
  status: "injected" | "key_miss" | "flag_blocked" | "disabled";
  matchedKeys: string[];
  reason: string;
}

export interface TurnRecord {
  id: string;
  index: number;
  createdAt: string;
  provider: string;
  model: string;
  userText: string;
  systemPrompt: string;
  historyCount: number;
  hits: WorldHit[];
  approxPromptTokens: number;
  injectedEntryIds: string[];
}

export interface Session {
  id: string;
  workId: string;
  versionId: string;
  versionLabel: string;
  state: SessionState;
  messages: Message[];
  turns: TurnRecord[];
  createdAt: string;
  updatedAt: string;
}
