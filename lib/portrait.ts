import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { completeLLM, extractJson, llmConfigured, type LLMConfig } from "./llm";
import { deriveSpec, normalizeSpec, renderAvatarSvg, type AvatarSpec } from "./avatar";
import type { Work } from "./types";

const SYSTEM = `你是角色美术指导，负责为互动叙事角色设计扁平动漫头像。
只输出一个 JSON 对象：
{"bg":["#111111","#222222"],"skin":"#ffe4d0","hair":"#3a2f45","hairStyle":"bob","eye":"#2a1f2e","outfit":"#443a63","accent":"#ffb86b","expression":"neutral","accessory":"headphones"}

约束：
- 颜色必须是 7 位十六进制（#rrggbb），整体偏暗色、低饱和，accent 用于耳机/高光；
- hairStyle 只能是 bob / long / short / twin；
- expression 只能是 neutral / smile / shy / surprised；
- accessory 只能是 headphones / glasses / none；
- 与角色人设一致，不要输出解释或 markdown。`;

async function designSpec(
  character: Work["character"],
  hint: string,
  useLLM: boolean,
  llm?: Partial<LLMConfig> | null,
): Promise<{ spec: AvatarSpec; provider: string }> {
  const fallback = deriveSpec(character.name, character.persona + hint);
  if (!useLLM || !llmConfigured(llm)) return { spec: fallback, provider: "local-palette" };
  try {
    const res = await completeLLM(
      [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `角色名：${character.name}\n人设：${character.persona}\n额外风格要求：${hint || "无"}\n请给出头像参数 JSON。`,
        },
      ],
      { json: true, temperature: 0.9 },
      llm,
    );
    return { spec: normalizeSpec(extractJson(res.text), fallback), provider: `${res.provider}:${res.model}` };
  } catch {
    return { spec: fallback, provider: "local-palette" };
  }
}

/**
 * 生成角色头像：模型只产出「配色/发型参数」，SVG 由服务端固定模板渲染。
 * 这样模型无法注入任意 markup，也保证同一套模板下画风一致。
 */
export async function generatePortrait(
  character: Work["character"],
  hint: string,
  opts: { useLLM?: boolean; llm?: Partial<LLMConfig> | null } = {},
): Promise<{ url: string; provider: string; spec: AvatarSpec }> {
  const { spec, provider } = await designSpec(character, hint, opts.useLLM !== false, opts.llm);
  const svg = renderAvatarSvg(spec);
  const fileName = `portrait-${randomUUID()}.svg`;
  const dir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, fileName), svg, "utf8");
  return { url: `/uploads/${fileName}`, provider, spec };
}
