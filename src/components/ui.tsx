"use client";

import { LARGE_FILE_BYTES, formatSize } from "@/lib/files";

export function Notice({ kind = "info", children }: { kind?: "info" | "error"; children: React.ReactNode }) {
  const cls =
    kind === "error"
      ? "border-danger-subtle-border bg-danger-subtle text-danger"
      : "border-line bg-panel text-ink-muted";
  return <div className={`rounded-md border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}

/** 読み込んだファイル名・サイズ・ページ数の1行表示 */
export function FileLine({
  name,
  size,
  pages,
  onClear,
}: {
  name: string;
  size: number;
  pages?: number;
  onClear?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="font-medium break-all">{name}</span>
      <span className="text-ink-muted">
        {formatSize(size)}
        {pages !== undefined && ` ・ ${pages}ページ`}
      </span>
      {size > LARGE_FILE_BYTES && (
        <span className="text-ink-muted">（大きいファイルのため処理に時間がかかることがあります）</span>
      )}
      {onClear && (
        <button type="button" onClick={onClear} className="btn-secondary ml-auto !py-1 text-xs">
          別のファイルを開く
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = "処理中…" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-muted">
      <span className="size-3.5 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label}
    </span>
  );
}

/** 未知のエラーを人向けの文にする */
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return "処理に失敗しました";
}
