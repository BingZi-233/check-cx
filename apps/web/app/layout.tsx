import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Check CX",
  description: "AI 模型 API 健康监控",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
