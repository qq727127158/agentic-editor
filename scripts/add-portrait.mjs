import fs from "node:fs/promises";

// 给已有作品和历史版本补上拟人头像（一次性迁移，可重复执行）
const file = "data/db.json";
const db = JSON.parse(await fs.readFile(file, "utf8"));
let n = 0;
for (const work of db.works) {
  if (work.character?.name === "林小满") {
    work.character.portrait = "/avatar-xiaoman.svg";
    n++;
  }
}
for (const version of db.versions) {
  if (version.snapshot?.character?.name === "林小满") {
    version.snapshot.character.portrait = "/avatar-xiaoman.svg";
    n++;
  }
}
await fs.writeFile(file, JSON.stringify(db, null, 2));
console.log(`updated ${n} records`);
