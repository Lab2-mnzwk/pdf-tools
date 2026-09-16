import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDF Tools",
  description:
    "PDFの表示・結合・ページ編集・書き込み・フォーム入力をブラウザ内で行うツール。ファイルはサーバーに送信されません。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
