import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PDF Tools",
  description:
    "PDFの表示・結合・ページ編集・書き込み・フォーム入力をブラウザ内で行うツール。ファイルはサーバーに送信されません。",
};

const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem("pdf-tools-theme");
    if (stored === "light" || stored === "dark") {
      document.documentElement.setAttribute("data-theme", stored);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
