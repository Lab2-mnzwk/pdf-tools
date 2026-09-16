"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PageViewport } from "pdfjs-dist";
import { renderPage, scaleToFitWidth } from "@/lib/pdfjs";

type Props = {
  doc: PDFDocumentProxy;
  /** 1 始まり */
  pageNumber: number;
  /** 倍率。fitWidth を指定したときは無視される */
  scale?: number;
  /** この幅に収める（CSS px） */
  fitWidth?: number;
  className?: string;
  style?: React.CSSProperties;
  onRendered?: (viewport: PageViewport) => void;
};

/** pdf.js で1ページを描画する canvas。doc・ページ・倍率が変わると描き直す。 */
export default function PageCanvas({ doc, pageNumber, scale = 1, fitWidth, className, style, onRendered }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onRenderedRef = useRef(onRendered);
  useEffect(() => {
    onRenderedRef.current = onRendered;
  });

  useEffect(() => {
    let cancelled = false;
    const canvas = ref.current;
    if (!canvas) return;
    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const s = fitWidth ? scaleToFitWidth(page, fitWidth) : scale;
        const { viewport } = await renderPage(page, canvas, s);
        if (!cancelled) {
          setError(null);
          onRenderedRef.current?.(viewport);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "描画に失敗しました");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, pageNumber, scale, fitWidth]);

  return (
    <>
      <canvas ref={ref} className={className} style={style} />
      {error && <p className="text-xs text-danger">{error}</p>}
    </>
  );
}
