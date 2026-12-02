import { findWork, readOnlyDB } from "@/lib/store";
import { fail, ok, readBody } from "@/lib/api";
import { generatePortrait } from "@/lib/portrait";
import { llmConfigFromRequest } from "@/lib/llm-request";

interface Body {
  workId?: string;
  hint?: string;
}

export async function POST(req: Request) {
  const body = await readBody<Body>(req);
  const work = body?.workId ? await readOnlyDB((db) => findWork(db, body.workId as string)) : undefined;
  const character = work?.character ?? {
    id: "char_default",
    name: "林小满",
    avatar: "🎧",
    persona: "夜班主播，嘴硬心软",
    speakingStyle: "短句",
  };
  try {
    const result = await generatePortrait(character, body?.hint?.trim() ?? "", {
      llm: llmConfigFromRequest(req),
    });
    return ok(result);
  } catch {
    return fail(500, "write_failed", "头像生成失败");
  }
}
