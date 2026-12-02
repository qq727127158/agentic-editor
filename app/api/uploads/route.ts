import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fail, ok } from "@/lib/api";

const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** 图片上传：存到 public/uploads，返回可直接放进元素 props.src 的地址。 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, "bad_form", "需要 multipart/form-data");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "file_required", "缺少文件");
  const ext = EXT[file.type];
  if (!ext) return fail(415, "unsupported_type", "只支持 PNG / JPEG / WebP / GIF");
  if (file.size > MAX_BYTES) return fail(413, "too_large", "图片超过 5MB");

  const name = `${randomUUID()}.${ext}`;
  const dir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return ok({ url: `/uploads/${name}`, size: file.size });
}
