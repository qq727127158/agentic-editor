/**
 * 自动录一段演示视频：编辑提案 → 应用 → 试玩 → 客厅 → 回私信 → 上下文。
 * 依赖：dev server 在跑、本机有 ffmpeg、Google Chrome。
 *   node scripts/record-demo.mjs [baseUrl] [outFile]
 */
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.argv[2] || "http://127.0.0.1:4325";
const OUT = process.argv[3] || path.join(process.cwd(), "docs", "assets", "demo.mp4");
const FRAMES = "/tmp/ae-frames";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9370;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = async (r) => JSON.parse(await r.text());
const post = async (p, body) => {
  const r = await fetch(BASE + p, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  return [r.status, await json(r)];
};

// 1) 准备：v1 → 应用第一步，得到 v2（这样“按钮改热区”提案才有东西可改）
await post("/api/demo/reset", { mode: "initial" });
const work = (await json(await fetch(`${BASE}/api/works/work_roommate`))).work;
const [, prop] = await post("/api/works/work_roommate/propose", {
  instruction: "在私信页增加一个可交互的客厅，并加一个从私信进入客厅的入口。",
  baseRevision: work.revision,
  engine: "mock",
});
await post("/api/works/work_roommate/apply", { baseRevision: work.revision, proposalId: prop.proposal.id });

fs.rmSync(FRAMES, { recursive: true, force: true });
fs.rmSync("/tmp/cdp-recorder", { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });

// 2) 启动 Chrome + CDP
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--disable-dev-shm-usage",
    `--remote-debugging-port=${PORT}`,
    "--user-data-dir=/tmp/cdp-recorder",
    "--hide-scrollbars",
    "--window-size=1280,800",
    "about:blank",
  ],
  { stdio: "ignore" },
);
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break;
  } catch {}
  await sleep(250);
}
const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let msgId = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const cb = pending.get(m.id);
    pending.delete(m.id);
    cb(m);
  }
});
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const i = ++msgId;
    pending.set(i, (m) => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const ev = async (x) => {
  const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true });
  return r.result?.value;
};
const waitFor = async (sel, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await ev(`!!document.querySelector(${JSON.stringify(sel)})`)) return true;
    await sleep(300);
  }
  return false;
};
const click = async (text) => {
  await ev(
    `(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.includes(${JSON.stringify(
      text,
    )}));if(b){b.click();return true}return false})()`,
  );
  await sleep(900);
};
const type = async (text) => {
  await ev(`(()=>{const i=document.querySelector('.pv-composer input');
    const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    s.call(i,${JSON.stringify(text)});
    i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await sleep(300);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

// 3) 采集：用 screencast（推送式，不阻塞页面操作）
let recording = true;
let frame = 0;
const tStart = Date.now();
const src = [];
const onFrame = (params) => {
  const file = path.join(FRAMES, `src-${String(frame).padStart(5, "0")}.jpg`);
  try {
    fs.writeFileSync(file, Buffer.from(params.data, "base64"));
    src.push({ file, ts: params.metadata.timestamp });
    frame++;
  } catch {}
  send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => {});
};
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Page.screencastFrame") onFrame(m.params);
});
await send("Page.startScreencast", {
  format: "jpeg",
  quality: 76,
  maxWidth: 1280,
  maxHeight: 800,
  everyNthFrame: 1,
});

// 4) 脚本
await send("Page.navigate", { url: `${BASE}/` });
await sleep(2200);
await send("Page.navigate", { url: `${BASE}/editor/work_roommate` });
await waitFor(".left .list-item");
await sleep(1500);
await click("② 按钮改热区");
await click("生成改动提案");
await sleep(4200); // 展示高亮 + ghost + 影响范围
await click("应用到草稿");
await sleep(2600); // 展示撤销 toast

// 补上第三步（世界书），让试玩能演示命中
const w2 = (await json(await fetch(`${BASE}/api/works/work_roommate`))).work;
const [, p3] = await post("/api/works/work_roommate/propose", {
  instruction: "新增一条世界书条目：只有玩家在客厅放下夜宵之后，聊到夜宵才会命中。",
  baseRevision: w2.revision,
  engine: "mock",
});
await post("/api/works/work_roommate/apply", { baseRevision: w2.revision, proposalId: p3.proposal.id });
const versions = (await json(await fetch(`${BASE}/api/works/work_roommate`))).versions;

await send("Page.navigate", { url: `${BASE}/play/work_roommate/${versions.at(-1).id}` });
await waitFor(".pv-composer input");
await sleep(2000);
await type("你下播啦？");
await click("发送");
await sleep(5200); // 等回复
await click("去客厅看看");
await sleep(2400);
await ev("document.querySelector('.pv-hotspot')?.click()");
await sleep(2600);
await click("私信");
await sleep(1800);
await click("本轮上下文");
await sleep(3000);

recording = false;
await send("Page.stopScreencast").catch(() => {});
const tEnd = Date.now();
chrome.kill();

// 按时间戳补齐帧（screencast 只在画面变化时推帧，静态片段要按真实时长重复）
src.sort((a, b) => a.ts - b.ts);
if (src.length < 5) throw new Error("screencast 帧太少，检查 Chrome 是否正常");
const FPS = 10;
let out = 0;
for (let i = 0; i < src.length; i++) {
  const nextTs = i + 1 < src.length ? src[i + 1].ts : src[i].ts + 0.15;
  const hold = Math.min(0.6, Math.max(0.05, nextTs - src[i].ts));
  const reps = Math.max(1, Math.round(hold * FPS));
  for (let k = 0; k < reps; k++) {
    fs.copyFileSync(src[i].file, path.join(FRAMES, `f-${String(out).padStart(5, "0")}.jpg`));
    out++;
  }
}
const realDuration = (tEnd - tStart) / 1000;
console.log(`screencast ${src.length} 帧 / ${realDuration.toFixed(1)}s → 补齐 ${out} 帧 @${FPS}fps`);

// 5) 编码
execFileSync(
  "ffmpeg",
  ["-y", "-framerate", "10", "-i", path.join(FRAMES, "f-%05d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-movflags", "+faststart", OUT],
  { stdio: "inherit" },
);
// 6) 恢复到完整演示数据
await fetch(`${BASE}/api/demo/reset`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ mode: "full" }),
});
console.log(`\n✔ 录屏完成：${OUT}（${frame} 帧）`);
