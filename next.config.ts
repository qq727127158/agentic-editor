import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  // 关掉开发环境的悬浮指示器，录屏时更干净
  devIndicators: false,
};

export default nextConfig;
