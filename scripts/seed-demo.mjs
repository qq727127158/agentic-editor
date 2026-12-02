/**
 * 用离线演示引擎把「客厅 → 热区 → 世界书」三步改动依次应用，生成 v2 / v3 / v4。
 * 需要 dev server 已启动：npm run dev，然后 npm run seed:demo
 */
const base = process.env.BASE_URL || "http://127.0.0.1:4325";
const json = async (r) => {
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch {
    return { raw: t };
  }
};
const post = async (path, body) => {
  const r = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return [r.status, await json(r)];
};

const works = (await json(await fetch(`${base}/api/works`))).works;
if (!works.length) throw new Error("没有作品");
const workId = works[0].id;

const steps = [
  "在私信页增加一个可交互的客厅，并加一个从私信进入客厅的入口。",
  "把客厅里「把夜宵放下」的按钮移到桌面热区，复用同一个动作。",
  "新增一条世界书条目：只有玩家在客厅放下夜宵之后，聊到夜宵才会命中。",
];

for (const instruction of steps) {
  let { work } = await json(await fetch(`${base}/api/works/${workId}`));
  const [ps, pr] = await post(`/api/works/${workId}/propose`, {
    instruction,
    baseRevision: work.revision,
    engine: "mock",
  });
  if (ps !== 200) throw new Error(pr.message);
  const [as, ar] = await post(`/api/works/${workId}/apply`, {
    baseRevision: work.revision,
    proposalId: pr.proposal.id,
  });
  if (as !== 200) throw new Error(ar.message ?? JSON.stringify(ar.issues));
  console.log(`✔ ${ar.version.label}`);
}

const data = await json(await fetch(`${base}/api/works/${workId}`));
console.log("\n版本：");
for (const v of data.versions) console.log(` - ${v.label}  →  /play/${workId}/${v.id}`);
