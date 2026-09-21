"use client";

import { useState } from "react";
import ViewTool from "@/components/tools/ViewTool";
import MergeTool from "@/components/tools/MergeTool";
import PagesTool from "@/components/tools/PagesTool";
import WriteTool from "@/components/tools/WriteTool";
import FormTool from "@/components/tools/FormTool";
import ThemeToggle from "@/components/ThemeToggle";

const TOOLS = [
  { id: "view", label: "表示", hint: "開いて閲覧する" },
  { id: "merge", label: "結合", hint: "複数を1つにまとめる" },
  { id: "pages", label: "ページ編集", hint: "抽出・削除・回転など" },
  { id: "write", label: "書き込み", hint: "文字を書き込む" },
  { id: "form", label: "フォーム", hint: "入力欄に記入する" },
] as const;

type ToolId = (typeof TOOLS)[number]["id"];

export default function Home() {
  const [tool, setTool] = useState<ToolId>("view");

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">PDF Tools</h1>
          <p className="mt-1 text-sm text-ink-muted">
            選択したファイルはサーバーに送信されず、すべてお使いの端末（PC・スマホ）内で処理が完結します。
          </p>
        </div>
        <ThemeToggle />
      </header>

      <nav className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-5" aria-label="ツール">
        {TOOLS.map((t) => {
          const active = t.id === tool;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              aria-current={active ? "page" : undefined}
              className={[
                "rounded-md border px-3 py-2 text-left transition-colors",
                active ? "border-accent bg-accent/5" : "border-line bg-surface hover:border-ink-muted",
              ].join(" ")}
            >
              <span className={["block text-sm", active ? "font-medium text-ink" : "text-ink"].join(" ")}>{t.label}</span>
              <span className="block text-xs text-ink-muted">{t.hint}</span>
            </button>
          );
        })}
      </nav>

      <main className="mt-4 flex-1">
        {tool === "view" && <ViewTool />}
        {tool === "merge" && <MergeTool />}
        {tool === "pages" && <PagesTool />}
        {tool === "write" && <WriteTool />}
        {tool === "form" && <FormTool />}
      </main>

      <footer className="mt-8 border-t border-line pt-3 text-xs text-ink-muted space-y-1">
        <p>表示に pdf.js、加工に pdf-lib、日本語フォントに Noto Sans JP（SIL OFL）を使用</p>
        <p className="text-right">
          © 2026{" "}
          <a
            href="https://lab-2.jp"
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink-muted hover:text-accent underline-offset-2 hover:underline transition-colors"
          >
            Lab_2
          </a>
        </p>
      </footer>
    </div>
  );
}
