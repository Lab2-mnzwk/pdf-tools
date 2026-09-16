"use client";

import { useEffect, useRef, useState } from "react";
import DropZone from "@/components/DropZone";
import PageCanvas from "@/components/PageCanvas";
import { FileLine, Notice, Spinner } from "@/components/ui";
import type { LoadedFile } from "@/lib/files";
import { usePdfDocument } from "@/lib/usePdfDocument";
import { useResetOn } from "@/lib/useResetOn";

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export default function ViewTool() {
  const [file, setFile] = useState<LoadedFile | null>(null);
  const { doc, error, loading } = usePdfDocument(file?.bytes ?? null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const areaRef = useRef<HTMLDivElement>(null);
  const [areaWidth, setAreaWidth] = useState(0);

  // 「幅に合わせる」用に表示領域の幅を追う
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setAreaWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  useResetOn(doc, () => setPage(1));

  // ←→ キーでページ送り
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") setPage((p) => Math.min(doc.numPages, p + 1));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(1, p - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc]);

  if (!file) return <DropZone onFiles={(f) => setFile(f[0])} />;

  const zoomIndex = zoom === "fit" ? -1 : ZOOMS.indexOf(zoom);
  const zoomOut = () => setZoom(zoomIndex <= 0 ? ZOOMS[0] : ZOOMS[zoomIndex - 1]);
  const zoomIn = () => setZoom(zoomIndex < 0 ? 1.25 : ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)]);

  return (
    <div className="space-y-3">
      <FileLine name={file.name} size={file.size} pages={doc?.numPages} onClear={() => setFile(null)} />
      {loading && <Spinner label="読み込み中…" />}
      {error && <Notice kind="error">{error}</Notice>}
      {doc && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" className="btn-secondary" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              前へ
            </button>
            <label className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={doc.numPages}
                value={page}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v >= 1 && v <= doc.numPages) setPage(v);
                }}
                className="input w-16 text-center"
              />
              <span className="text-ink-muted">/ {doc.numPages}</span>
            </label>
            <button type="button" className="btn-secondary" onClick={() => setPage((p) => Math.min(doc.numPages, p + 1))} disabled={page >= doc.numPages}>
              次へ
            </button>
            <span className="mx-1 h-5 w-px bg-line" />
            <button type="button" className="btn-secondary" onClick={zoomOut} aria-label="縮小">
              −
            </button>
            <span className="w-14 text-center tabular-nums text-ink-muted">{zoom === "fit" ? "幅" : `${Math.round(zoom * 100)}%`}</span>
            <button type="button" className="btn-secondary" onClick={zoomIn} aria-label="拡大">
              ＋
            </button>
            <button type="button" className="btn-secondary" onClick={() => setZoom("fit")} disabled={zoom === "fit"}>
              幅に合わせる
            </button>
          </div>
          <div ref={areaRef} className="overflow-auto rounded-md border border-line bg-panel p-3">
            <div className="flex min-w-max justify-center">
              <PageCanvas
                doc={doc}
                pageNumber={page}
                scale={zoom === "fit" ? 1 : zoom}
                fitWidth={zoom === "fit" && areaWidth > 0 ? Math.max(200, areaWidth - 24) : undefined}
                className="bg-white shadow-sm"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
