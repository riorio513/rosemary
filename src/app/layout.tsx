import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ローズマリー | 冷蔵庫管理",
  description: "冷蔵庫の中身を記録して、期限切れを防ごう",
};

export const viewport: Viewport = {
  themeColor: "#2c7a5f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
