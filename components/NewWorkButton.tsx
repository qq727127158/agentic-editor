"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function NewWorkButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const res = await fetch("/api/works", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (res.ok) router.push(`/editor/${json.work.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="btn btn-primary" onClick={create} disabled={busy}>
      {busy ? "创建中…" : "+ 新建作品"}
    </button>
  );
}
