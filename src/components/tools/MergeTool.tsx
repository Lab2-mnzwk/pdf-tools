"use client";

import { useEffect, useState } from "react";
import DropZone from "@/components/DropZone";
import { Notice, Spinner, errorMessage } from "@/components/ui";
import { download, formatSize, withSuffix, type LoadedFile } from "@/lib/files";
import { merge, openForEdit } from "@/lib/pdflib";

type Entry = LoadedFile & { pages: number | null; error: string | null };

export default function MergeTool() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 追加されたファイルのページ数を読む（開けないものはエラー表示）
  useEffect(() => {
    const pending = entries.filter((e) => e.pages === null && e.error === null);
    if (pending.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const p of pending) {
        let pages: number | null = null;
        let err: string | null = null;
        try {
          pages = (await openForEdit(p.bytes)).getPageCount();
        } catch (e) {
          err = errorMessage(e);
        }
        if (cancelled) return;
        setEntries((prev) => prev.map((e) => (e.id === p.id ? { ...e, pages, error: err } : e)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entries]);

  const add = (files: LoadedFile[]) =>
    setEntries((prev) => [...prev, ...files.map((f) => ({ ...f, pages: null, error: null }))]);

  const move = (i: number, dir: -1 | 1) =>
    setEntries((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const remove = (id: string) => setEntries((prev) => prev.filter((e) => e.id !== id));

  const ready = entries.filter((e) => e.pages !== null);
  const totalPages = ready.reduce((n, e) => n + (e.pages ?? 0), 0);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await merge(ready.map((e) => e.bytes));
      download(out, withSuffix(ready[0].name, "_結合"));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (entries.length === 0) return <DropZone multiple onFiles={add} />;

  return (
    <div className="space-y-3">
      <ol className="divide-y divide-line rounded-md border border-line">
        {entries.map((e, i) => (
          <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="w-6 text-right tabular-nums text-ink-muted">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{e.name}</span>
              <span className="text-ink-muted">
                {formatSize(e.size)}
                {e.pages !== null && ` ・ ${e.pages}ページ`}
              </span>
              {e.error && <span className="block text-danger">{e.error}</span>}
            </span>
            <button type="button" className="btn-secondary !px-2" onClick={() => move(i, -1)} disabled={i === 0} aria-label="上へ">
              ↑
            </button>
            <button type="button" className="btn-secondary !px-2" onClick={() => move(i, 1)} disabled={i === entries.length - 1} aria-label="下へ">
              ↓
            </button>
            <button type="button" className="btn-danger !px-2" onClick={() => remove(e.id)} aria-label="外す">
              ×
            </button>
          </li>
        ))}
      </ol>

      <DropZone multiple compact onFiles={add} label="さらに追加する" />

      {error && <Notice kind="error">{error}</Notice>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={run} disabled={busy || ready.length < 2}>
          この順で結合してダウンロード
        </button>
        <span className="text-sm text-ink-muted">
          {ready.length}ファイル ・ 合計 {totalPages}ページ
          {ready.length < 2 && " （2つ以上必要です）"}
        </span>
        {busy && <Spinner />}
      </div>
    </div>
  );
}
