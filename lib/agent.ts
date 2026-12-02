import { completeLLM, extractJson, llmConfigured, llmInfo, type ChatMessage, type LLMConfig } from "./llm";
import { mockPropose, type ProposeResult } from "./mock";
import type { PatchOp, Work } from "./types";
import { generatePortrait } from "./portrait";

const EDITOR_SYSTEM = `你是互动叙事作品的「AI 编辑助手」。你不是在写小说，而是在改写一份结构化的作品数据（JSON）。
作者会给你一条中文指令，你要定位到具体对象，提出最小、可审阅的改动。

只输出一个 JSON 对象，不要 markdown：
{"rationale":"一句话说明你改了什么、为什么","operations":[<操作>]}

操作格式：
- {"op":"add","path":"pages","value":{Page}}
- {"op":"add","path":"pages/<pageId>/elements","value":{Element}}
- {"op":"add","path":"actions","value":{Action}}
- {"op":"add","path":"worldBook","value":{Entry}}
- {"op":"update","path":"<已有对象路径>","value":{要合并的字段}}
- {"op":"remove","path":"<已有对象路径>"}

可更新路径示例：pages/page_chat、pages/page_chat/elements/el_knock_btn、actions/act_knock、worldBook/wb_stream、character、opening、settings

结构定义：
Page = {id,name,kind:"chat"|"scene",theme:{bg,accent,bubble,stage?},elements:Element[]}
Element = {id,type,name,rect:{x,y,w,h},props}
  type ∈ chat|composer|button|hotspot|text|image|nav
  rect 为舞台百分比 0-100，手机竖屏 390×760
  props = {label?,text?,placeholder?,actionId?,tone?:"primary"|"ghost"|"danger"|"soft",align?,fontSize?,hint?}
Action = {id,name,description,effects:[Effect]}
  Effect ∈ {type:"setFlag",flag,value} | {type:"addMessage",from:"character"|"system",text}
         | {type:"navigate",pageId} | {type:"setVar",key,value} | {type:"addItem",item}
Entry = {id,title,keys:string[],content,enabled:true,requireFlags:string[],excludeFlags:string[],priority:number}

硬性约束：
1. 引用已有对象必须用真实 id；元素的 props.actionId 必须指向已有或本次新增的动作，不能编造。
2. 不要删除仍被元素引用的动作；删除页面前确认没有 navigate 指向它。
3. 元素之间不要重叠、不要超出 0-100 边界。
4. 新 id 前缀：page_ / el_ / act_ / wb_。
5. 只做作者要求的事，不要顺手重写无关内容。
6. 如果指令无法完成，operations 返回空数组，并在 rationale 里说明原因。
7. 不要凭空编写图片地址；作者要求生成/更换头像时，系统会先用专用生成器处理。`;

function summarizeWork(work: Work): string {
  return JSON.stringify(
    {
      id: work.id,
      title: work.title,
      character: work.character,
      opening: work.opening,
      settings: work.settings,
      pages: work.pages,
      actions: work.actions,
      worldBook: work.worldBook,
    },
    null,
    0,
  );
}

function normalizeOps(raw: unknown): PatchOp[] {
  if (!Array.isArray(raw)) throw new Error("operations 不是数组");
  return raw.map((op, i) => {
    if (!op || typeof op !== "object") throw new Error(`第 ${i + 1} 个操作格式不正确`);
    const rec = op as Record<string, unknown>;
    const kind = rec.op;
    if (kind !== "add" && kind !== "update" && kind !== "remove")
      throw new Error(`第 ${i + 1} 个操作类型无效：${String(kind)}`);
    if (typeof rec.path !== "string" || !rec.path) throw new Error(`第 ${i + 1} 个操作缺少 path`);
    if (kind === "remove") return { op: "remove", path: rec.path };
    if (!("value" in rec)) throw new Error(`第 ${i + 1} 个操作缺少 value`);
    return { op: kind, path: rec.path, value: rec.value } as PatchOp;
  });
}

export async function proposeChanges(
  work: Work,
  instruction: string,
  focus?: { pageId?: string; elementId?: string },
  engine?: "auto" | "mock",
  llm?: Partial<LLMConfig> | null,
): Promise<ProposeResult> {
  // 头像请求走专用生成器：模型只出配色/发型参数，服务端渲染 SVG
  const avatarIntent = /头像|立绘|人像|avatar|portrait/i.test(instruction);
  const otherEdit = /客厅|页面|按钮|热区|世界书|动作|文字|颜色|布局|场景/.test(instruction);
  if (avatarIntent && !otherEdit) {
    const result = await generatePortrait(work.character, instruction, { useLLM: engine !== "mock", llm });
    return {
      provider: result.provider,
      rationale: `已按角色设定生成新头像，并写入角色立绘（${result.url}）。`,
      operations: [{ op: "update", path: "character", value: { portrait: result.url } }],
    };
  }

  if (engine === "mock" || !llmConfigured(llm)) return mockPropose(work, instruction);

  const focusLine = focus?.elementId
    ? `作者当前选中的元素：pages/${focus.pageId}/elements/${focus.elementId}`
    : focus?.pageId
      ? `作者当前打开的页面：pages/${focus.pageId}`
      : "作者没有指定对象，请根据指令自行定位。";

  const messages: ChatMessage[] = [
    { role: "system", content: EDITOR_SYSTEM },
    {
      role: "user",
      content: [
        `当前作品数据（revision ${work.revision}）：`,
        summarizeWork(work),
        "",
        focusLine,
        `作者指令：${instruction}`,
        "请输出 JSON。",
      ].join("\n"),
    },
  ];

  const res = await completeLLM(messages, { json: true, temperature: 0.2 }, llm);
  const data = extractJson(res.text) as { rationale?: unknown; operations?: unknown };
  const operations = normalizeOps(data.operations ?? []);
  const rationale = typeof data.rationale === "string" ? data.rationale : "（模型未给出说明）";
  return { operations, rationale, provider: `${res.provider}:${res.model}` };
}
