"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DemoResetButton({ mode = "full" }: { mode?: "initial" | "full" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function reset() {
    const message =
      mode === "initial"
        ? "会先备份当前 data/db.json，然后重置为只有 v1 初始版，方便从零演示 AI 改稿。继续？"
        : "会先备份当前 data/db.json，然后重置为 v1–v4 演示版本。继续？";
    if (!confirm(message)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.message ?? "重置失败");
        return;
      }
      alert(
        `已重置：${json.versions.map((v: { label: string }) => v.label).join(" / ")}${
          json.backup ? `\n备份：${json.backup}` : ""
        }`,
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="btn btn-ghost" onClick={reset} disabled={busy}>
      {busy ? "重置中…" : mode === "initial" ? "从 v1 开始演示" : "生成完整演示 v1–v4"}
    </button>
  );
}
