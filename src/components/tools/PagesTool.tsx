"use client";

import { useMemo, useState } from "react";
import DropZone from "@/components/DropZone";
import Thumb from "@/components/Thumb";
import { FileLine, Notice, Spinner, errorMessage } from "@/components/ui";
import { download, parsePageRanges, withSuffix, type LoadedFile } from "@/lib/files";
import { rebuildPages, splitEveryPage, type PageEdit } from "@/lib/pdflib";
import { usePdfDocument } from "@/lib/usePdfDocument";
import { useResetOn } from "@/lib/useResetOn";

type Item = PageEdit & { key: string };

const THUMB_WIDTH = 150;

export default function PagesTool() {
  const [file, setFile] = useState<LoadedFile | null>(null);
  const { doc, error: loadError, loading } = usePdfDocument(file?.bytes ?? null);
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rangeText, setRangeText] = useState("");
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setItems(doc ? Array.from({ length: doc.numPages }, (_, i) => ({ key: `p${i}`, index: i, rotate: 0 })) : []);
    setSelected(new Set());
    setRangeText("");
  };
  useResetOn(doc, reset);

  const original = useMemo(() => items.every((it, i) => it.index === i && it.rotate === 0) && items.length === (doc?.numPages ?? 0), [items, doc]);

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const selectByRange = () => {
    // 範囲は「現在の並び」に対する番号として解釈する
    const idx = parsePageRanges(rangeText, items.length);
    setSelected(new Set(idx.map((i) => items[i].key)));
  };

  const rotateSelected = () =>
    setItems((prev) =>
      prev.map((it) => (selected.has(it.key) ? { ...it, rotate: (((it.rotate + 90) % 360) as PageEdit["rotate"]) } : it)),
    );

  const deleteSelected = () => {
    setItems((prev) => prev.filter((it) => !selected.has(it.key)));
    setSelected(new Set());
  };

  const onDrop = (targetKey: string) => {
    if (!dragKey || dragKey === targetKey) return;
    setItems((prev) => {
      const from = prev.findIndex((it) => it.key === dragKey);
      const to = prev.findIndex((it) => it.key === targetKey);
      if (from < 0 || to < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDragKey(null);
  };

  const withBusy = async (label: string, fn: () => Promise<void>) => {
    if (!file) return;
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const saveAll = () =>
    withBusy("保存", async () => {
      const out = await rebuildPages(file!.bytes, items);
      download(out, withSuffix(file!.name, "_編集"));
    });

  const extractSelected = () =>
    withBusy("抽出", async () => {
      const picked = items.filter((it) => selected.has(it.key));
      const out = await rebuildPages(file!.bytes, picked);
      download(out, withSuffix(file!.name, "_抽出"));
    });

  const splitAll = () =>
    withBusy("分割", async () => {
      const base = await rebuildPages(file!.bytes, items);
      const parts = await splitEveryPage(base);
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const stem = file!.name.replace(/\.pdf$/i, "");
      const digits = String(parts.length).length;
      parts.forEach((p, i) => zip.file(`${stem}_${String(i + 1).padStart(digits, "0")}.pdf`, p));
      const blob = await zip.generateAsync({ type: "uint8array" });
      download(blob, `${stem}_分割.zip`, "application/zip");
    });

  if (!file) return <DropZone onFiles={(f) => setFile(f[0])} />;

  return (
    <div className="space-y-3">
      <FileLine name={file.name} size={file.size} pages={doc?.numPages} onClear={() => setFile(null)} />
      {loading && <Spinner label="読み込み中…" />}
      {loadError && <Notice kind="error">{loadError}</Notice>}

      {doc && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" className="btn-secondary" onClick={() => setSelected(new Set(items.map((i) => i.key)))}>
              すべて選択
            </button>
            <button type="button" className="btn-secondary" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
              選択解除
            </button>
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                selectByRange();
              }}
            >
              <input
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                placeholder="例: 1-3, 5, 8-"
                className="input w-36"
                aria-label="ページ指定"
              />
              <button type="submit" className="btn-secondary" disabled={!rangeText.trim()}>
                指定して選択
              </button>
            </form>
            <span className="mx-1 h-5 w-px bg-line" />
            <button type="button" className="btn-secondary" onClick={rotateSelected} disabled={selected.size === 0}>
              右に90°回転
            </button>
            <button type="button" className="btn-danger" onClick={deleteSelected} disabled={selected.size === 0}>
              削除
            </button>
            <button type="button" className="btn-secondary" onClick={extractSelected} disabled={selected.size === 0 || busy !== null}>
              別ファイルに抽出
            </button>
            <span className="text-ink-muted">{selected.size > 0 ? `${selected.size}ページ選択中` : "サムネイルをクリックで選択、ドラッグで並べ替え"}</span>
          </div>

          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 rounded-md border border-line bg-panel p-3">
            {items.map((it, i) => {
              const isSel = selected.has(it.key);
              return (
                <li
                  key={it.key}
                  draggable
                  onDragStart={() => setDragKey(it.key)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => onDrop(it.key)}
                  onDragEnd={() => setDragKey(null)}
                  onClick={() => toggle(it.key)}
                  className={[
                    "cursor-pointer select-none rounded-md border-2 p-1 transition-colors",
                    isSel ? "border-accent bg-accent/10" : "border-transparent hover:border-line",
                    dragKey === it.key ? "opacity-40" : "",
                  ].join(" ")}
                >
                  <Thumb doc={doc} pageNumber={it.index + 1} width={THUMB_WIDTH - 10} rotate={it.rotate} />
                  <div className="mt-1 flex items-center justify-between px-1 text-xs text-ink-muted">
                    <span>{i + 1}</span>
                    <span>
                      {it.index + 1 !== i + 1 && `元${it.index + 1}`}
                      {it.rotate !== 0 && ` ${it.rotate}°`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
          {items.length === 0 && <Notice>すべてのページを削除しました。「元に戻す」で戻せます。</Notice>}

          {error && <Notice kind="error">{error}</Notice>}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" onClick={saveAll} disabled={busy !== null || items.length === 0 || original}>
              この内容で保存
            </button>
            <button type="button" className="btn-secondary" onClick={splitAll} disabled={busy !== null || items.length === 0}>
              1ページずつ分割（ZIP）
            </button>
            <button type="button" className="btn-secondary" onClick={reset} disabled={original}>
              元に戻す
            </button>
            {busy && <Spinner label={`${busy}中…`} />}
            {original && items.length > 0 && <span className="text-sm text-ink-muted">元のままです（変更するとダウンロードできます）</span>}
          </div>
        </>
      )}
    </div>
  );
}
