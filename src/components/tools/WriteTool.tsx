"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PageViewport } from "pdfjs-dist";
import DropZone from "@/components/DropZone";
import PageCanvas from "@/components/PageCanvas";
import { FileLine, Notice, Spinner, errorMessage } from "@/components/ui";
import { download, newId, withSuffix, type LoadedFile } from "@/lib/files";
import { loadJapaneseFontBytes, writeTexts, type TextColor, type TextItem } from "@/lib/pdflib";
import { usePdfDocument } from "@/lib/usePdfDocument";
import { useResetOn } from "@/lib/useResetOn";

/** 画面上の項目。x, y は PDF ユーザー座標での「文字の左上」 */
type Item = Omit<TextItem, "x" | "y"> & { ax: number; ay: number };

const SIZES = [9, 10.5, 12, 14, 18, 24, 36];
const COLORS: { id: TextColor; label: string; css: string }[] = [
  { id: "black", label: "黒", css: "#000" },
  { id: "red", label: "赤", css: "#d91a1a" },
  { id: "blue", label: "青", css: "#1a40cc" },
];
/** フォントのアセント（em に対する比率）。左上基準→ベースライン変換に使う */
const ASCENT = 0.88;
const LINE_HEIGHT = 1.3;

function todayJa(): string {
  const d = new Date();
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export default function WriteTool() {
  const [file, setFile] = useState<LoadedFile | null>(null);
  const { doc, error: loadError, loading } = usePdfDocument(file?.bytes ?? null);
  const [page, setPage] = useState(1);
  /** 描画済みの表示サイズ（CSS px）。倍率の計算にだけ使う */
  const [viewport, setViewport] = useState<PageViewport | null>(null);
  /** 現在ページの基準ビューポート（scale 1・ページ回転込み）。座標変換はこれで行う */
  const [base, setBase] = useState<{ pageNumber: number; viewport: PageViewport } | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [size, setSize] = useState(12);
  const [color, setColor] = useState<TextColor>("black");
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [areaWidth, setAreaWidth] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useResetOn(doc, () => {
    setPage(1);
    setItems([]);
    setSelectedId(null);
    setViewport(null);
  });

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setAreaWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  // ページが変わったら基準ビューポートを取り直す（描画を待たずに座標変換できるようにする）
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    doc.getPage(page).then((p) => {
      if (!cancelled) setBase({ pageNumber: page, viewport: p.getViewport({ scale: 1 }) });
    });
    return () => {
      cancelled = true;
    };
  }, [doc, page]);

  const baseViewport = base && base.pageNumber === page ? base.viewport : null;

  // プレビュー用フォントを先読み（PDF に埋め込むものと同じファイル）
  useEffect(() => {
    if (doc) void loadJapaneseFontBytes().catch(() => undefined);
  }, [doc]);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  // 選択中の項目を編集すると即反映
  const updateSelected = (patch: Partial<Item>) => {
    if (!selectedId) return;
    setItems((prev) => prev.map((i) => (i.id === selectedId ? { ...i, ...patch } : i)));
  };

  const currentText = selected ? selected.text : draft;
  const setCurrentText = (t: string) => (selected ? updateSelected({ text: t }) : setDraft(t));
  const currentSize = selected ? selected.size : size;
  const setCurrentSize = (s: number) => {
    setSize(s);
    if (selected) updateSelected({ size: s });
  };
  const currentColor = selected ? selected.color : color;
  const setCurrentColor = (c: TextColor) => {
    setColor(c);
    if (selected) updateSelected({ color: c });
  };

  // ページ上のクリック位置に、いま入力欄にある文字を置く
  const placeAt = (clientX: number, clientY: number, target: HTMLElement) => {
    if (!baseViewport || !doc) return;
    const text = currentText.trim() ? currentText : "";
    if (!text) {
      setHint("先に右の入力欄へ文字を入れてから、ページをクリックしてください");
      textareaRef.current?.focus();
      return;
    }
    // 要素の実寸に対する割合で取り、描画倍率の変化に影響されないようにする
    const rect = target.getBoundingClientRect();
    const fx = (clientX - rect.left) / rect.width;
    const fy = (clientY - rect.top) / rect.height;
    const [ax, ay] = baseViewport.convertToPdfPoint(fx * baseViewport.width, fy * baseViewport.height);
    const item: Item = {
      id: newId(),
      pageIndex: page - 1,
      text,
      ax,
      ay,
      rotate: baseViewport.rotation,
      size: currentSize,
      color: currentColor,
    };
    setItems((prev) => [...prev, item]);
    setSelectedId(item.id);
    setHint(null);
  };

  // 置いた文字のドラッグ移動
  const dragRef = useRef<{ id: string; startX: number; startY: number; ax: number; ay: number; moved: boolean } | null>(null);
  const onItemPointerDown = (e: React.PointerEvent, item: Item) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { id: item.id, startX: e.clientX, startY: e.clientY, ax: item.ax, ay: item.ay, moved: false };
    setSelectedId(item.id);
  };
  const onItemPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !baseViewport || !viewport) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    // 表示上の移動量 → 基準倍率に戻し → PDF 座標へ（原点差分で回転も吸収）
    const ratio = viewport.width / baseViewport.width;
    const [ox, oy] = baseViewport.convertToPdfPoint(0, 0);
    const [px, py] = baseViewport.convertToPdfPoint(dx / ratio, dy / ratio);
    const nax = d.ax + (px - ox);
    const nay = d.ay + (py - oy);
    setItems((prev) => prev.map((i) => (i.id === d.id ? { ...i, ax: nax, ay: nay } : i)));
  };
  const onItemPointerUp = () => {
    dragRef.current = null;
  };

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    setItems((prev) => prev.filter((i) => i.id !== selectedId));
    setSelectedId(null);
  }, [selectedId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") setSelectedId(null);
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) removeSelected();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, removeSelected]);

  const save = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const texts: TextItem[] = items.map((i) => {
        // 左上 → ベースライン左端。表示上の「下」方向は回転に応じて回る
        const rad = (i.rotate * Math.PI) / 180;
        const asc = i.size * ASCENT;
        return {
          id: i.id,
          pageIndex: i.pageIndex,
          text: i.text,
          x: i.ax + asc * Math.sin(rad),
          y: i.ay - asc * Math.cos(rad),
          rotate: i.rotate,
          size: i.size,
          color: i.color,
        };
      });
      const out = await writeTexts(file.bytes, texts);
      download(out, withSuffix(file.name, "_書込"));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!file) return <DropZone onFiles={(f) => setFile(f[0])} />;

  // 表示倍率（描画済みサイズ ÷ 基準サイズ）
  const scale = viewport && baseViewport ? viewport.width / baseViewport.width : 1;
  const pageItems = items.filter((i) => i.pageIndex === page - 1);

  return (
    <div className="space-y-3">
      <FileLine name={file.name} size={file.size} pages={doc?.numPages} onClear={() => setFile(null)} />
      {loading && <Spinner label="読み込み中…" />}
      {loadError && <Notice kind="error">{loadError}</Notice>}

      {doc && (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          {/* ページ */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" className="btn-secondary" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                前へ
              </button>
              <span className="tabular-nums text-ink-muted">
                {page} / {doc.numPages}
              </span>
              <button type="button" className="btn-secondary" onClick={() => setPage((p) => Math.min(doc.numPages, p + 1))} disabled={page >= doc.numPages}>
                次へ
              </button>
              <span className="text-ink-muted">{hint ?? "ページをクリックした位置に、入力欄の文字を置きます"}</span>
            </div>
            <div ref={areaRef} className="overflow-auto rounded-md border border-line bg-panel p-3">
              <div className="flex min-w-max justify-center">
                <div
                  className="relative cursor-crosshair bg-white shadow-sm"
                  onClick={(e) => placeAt(e.clientX, e.clientY, e.currentTarget)}
                >
                  <PageCanvas
                    doc={doc}
                    pageNumber={page}
                    fitWidth={areaWidth > 0 ? Math.max(200, areaWidth - 24) : undefined}
                    className="block"
                    onRendered={setViewport}
                  />
                  {baseViewport &&
                    pageItems.map((it) => {
                      const [bx, by] = baseViewport.convertToViewportPoint(it.ax, it.ay);
                      const vx = bx * scale;
                      const vy = by * scale;
                      const isSel = it.id === selectedId;
                      return (
                        <div
                          key={it.id}
                          onPointerDown={(e) => onItemPointerDown(e, it)}
                          onPointerMove={onItemPointerMove}
                          onPointerUp={onItemPointerUp}
                          onClick={(e) => e.stopPropagation()}
                          className={[
                            "absolute cursor-move touch-none whitespace-pre outline-offset-1",
                            isSel ? "outline-2 outline-accent" : "hover:outline-1 hover:outline-line",
                          ].join(" ")}
                          style={{
                            left: vx,
                            top: vy,
                            fontFamily: '"PDF Noto Sans JP", sans-serif',
                            fontSize: it.size * scale,
                            lineHeight: LINE_HEIGHT,
                            color: COLORS.find((c) => c.id === it.color)?.css,
                          }}
                        >
                          {it.text}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>

          {/* 入力 */}
          <div className="space-y-3">
            <div className="text-sm font-medium">{selected ? "選択中の文字を編集" : "置く文字"}</div>
            <textarea
              ref={textareaRef}
              value={currentText}
              onChange={(e) => setCurrentText(e.target.value)}
              rows={3}
              placeholder="例: 令和8年9月15日 受付"
              className="input w-full"
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-1">
                <span className="text-ink-muted">大きさ</span>
                <select value={currentSize} onChange={(e) => setCurrentSize(Number(e.target.value))} className="input">
                  {SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}pt
                    </option>
                  ))}
                </select>
              </label>
              <span className="flex items-center gap-1">
                {COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCurrentColor(c.id)}
                    aria-label={c.label}
                    aria-pressed={currentColor === c.id}
                    className={["size-6 rounded-full border-2", currentColor === c.id ? "border-ink" : "border-transparent"].join(" ")}
                    style={{ background: c.css }}
                  />
                ))}
              </span>
              <button type="button" className="btn-secondary" onClick={() => setCurrentText(todayJa())}>
                今日の日付
              </button>
            </div>
            {selected && (
              <div className="flex gap-2">
                <button type="button" className="btn-danger" onClick={removeSelected}>
                  この文字を削除
                </button>
                <button type="button" className="btn-secondary" onClick={() => setSelectedId(null)}>
                  選択解除
                </button>
              </div>
            )}

            {items.length > 0 && (
              <div>
                <div className="mb-1 text-sm text-ink-muted">置いた文字（{items.length}）</div>
                <ul className="max-h-60 divide-y divide-line overflow-auto rounded-md border border-line text-sm">
                  {items.map((it) => (
                    <li key={it.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPage(it.pageIndex + 1);
                          setSelectedId(it.id);
                        }}
                        className={["flex w-full items-baseline gap-2 px-2 py-1.5 text-left hover:bg-panel", it.id === selectedId ? "bg-accent/10" : ""].join(" ")}
                      >
                        <span className="shrink-0 tabular-nums text-ink-muted">p.{it.pageIndex + 1}</span>
                        <span className="truncate">{it.text.split("\n")[0]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {error && <Notice kind="error">{error}</Notice>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary" onClick={save} disabled={busy || items.length === 0}>
                書き込んでダウンロード
              </button>
              {busy && <Spinner />}
            </div>
            <p className="text-xs text-ink-muted">元のファイルは変更されません。書き込んだ文字は新しいPDFとして保存されます。</p>
          </div>
        </div>
      )}
    </div>
  );
}
