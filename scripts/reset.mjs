import { rm } from "node:fs/promises";
import path from "node:path";

const file = path.join(process.cwd(), "data", "db.json");
await rm(file, { force: true });
console.log("已删除 data/db.json。重启 dev server 后会重新生成初始作品与 v1 版本。");
