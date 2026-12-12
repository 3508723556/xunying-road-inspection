import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "巡鹰 · 道路交通视频巡查工作台",
  description: "导入巡查视频，抽帧分析、人工复核、事件归档与巡查报告。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
