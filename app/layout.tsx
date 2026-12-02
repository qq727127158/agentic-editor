import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agentic 作品编辑器 · 我的合租室友是主播",
  description: "用 AI 助手改作品，改完直接试玩：编辑器 / AI 编辑链路 / 玩家运行时",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
