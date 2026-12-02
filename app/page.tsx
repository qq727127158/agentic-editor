import Link from "next/link";
import { readOnlyDB } from "@/lib/store";
import { NewWorkButton } from "@/components/NewWorkButton";
import { DemoResetButton } from "@/components/DemoResetButton";
import { ModelSettings } from "@/components/ModelSettings";

export const dynamic = "force-dynamic";

export default async function Home() {
  const works = await readOnlyDB((db) =>
    db.works
      .map((w) => ({
        id: w.id,
        title: w.title,
        logline: w.logline,
        revision: w.revision,
        updatedAt: w.updatedAt,
        pages: w.pages.length,
        versions: db.versions.filter((v) => v.workId === w.id).length,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  return (
    <main className="home">
      <section className="hero">
        <span className="eyebrow">Agentic Authoring · 全栈实作</span>
        <h1>我的合租室友是主播</h1>
        <p>
          一个把「创作 → AI 改稿 → 试玩」串成闭环的作品编辑器。同一份作品数据同时驱动编辑画布和手机端运行时；
          AI 助手只能提交可审阅的改动提案，校验不通过就退回，旧版本始终可玩。
        </p>
        <div className="hero-actions">
          <NewWorkButton />
          <DemoResetButton mode="initial" />
          <ModelSettings />
          <DemoResetButton mode="full" />
          {works[0] && (
            <Link className="btn" href={`/editor/${works[0].id}`}>
              打开示例作品
            </Link>
          )}
        </div>
      </section>

      <section className="flow">
        <div className="flow-step">
          <b>1 · 私信开场</b>
          玩家从一条深夜私信进入故事，和主播室友林小满对话。
        </div>
        <div className="flow-step">
          <b>2 · AI 加客厅</b>
          助手新增场景页、入口按钮和动作，作者审阅 diff 后应用。
        </div>
        <div className="flow-step">
          <b>3 · 放下夜宵</b>
          场景动作写入游玩状态，回到私信后能看到结果。
        </div>
        <div className="flow-step">
          <b>4 · 世界书命中</b>
          新增条目并挂上前置条件，命中与否都能在上下文面板核对。
        </div>
      </section>

      <h2 style={{ marginBottom: 12, color: "var(--muted)" }}>作品</h2>
      <div className="work-grid">
        {works.map((w) => (
          <Link key={w.id} className="work-card" href={`/editor/${w.id}`}>
            <h3>{w.title}</h3>
            <p className="hint" style={{ margin: 0 }}>
              {w.logline}
            </p>
            <div className="work-meta">
              <span className="pill">v{w.revision}</span>
              <span className="pill">{w.pages} 页</span>
              <span className="pill">{w.versions} 个版本</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
