"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import PageCanvas from "./PageCanvas";

type Props = {
  doc: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  /** 表示上だけ加える回転（CSS） */
  rotate?: number;
};

/** 画面に入ったときだけ描画するサムネイル */
export default function Thumb({ doc, pageNumber, width, rotate = 0 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="flex items-center justify-center overflow-hidden"
      style={{ width, height: width * 1.45 }}
    >
      {visible ? (
        <PageCanvas
          doc={doc}
          pageNumber={pageNumber}
          fitWidth={width - 8}
          className="max-w-full bg-white shadow-sm transition-transform"
          // 回転で縦横が入れ替わるので、はみ出さないよう縮める
          style={{ transform: rotate % 180 !== 0 ? `rotate(${rotate}deg) scale(0.8)` : `rotate(${rotate}deg)` }}
        />
      ) : (
        <div className="size-full animate-pulse bg-line/40" />
      )}
    </div>
  );
}
