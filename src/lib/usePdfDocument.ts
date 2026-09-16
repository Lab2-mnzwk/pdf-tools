"use client";

import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { openForView } from "./pdfjs";

type Result = { doc: PDFDocumentProxy | null; error: string | null; loading: boolean };
type Loaded = { bytes: Uint8Array; doc: PDFDocumentProxy | null; error: string | null };

/** バイト列を pdf.js で開き、表示用の文書を返す。bytes が変わると開き直す。 */
export function usePdfDocument(bytes: Uint8Array | null): Result {
  // どの bytes に対する結果かを一緒に持ち、bytes が変わった直後は「読み込み中」として扱う
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!bytes) return;
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    openForView(bytes)
      .then((doc) => {
        if (cancelled) {
          void doc.loadingTask.destroy();
          return;
        }
        opened = doc;
        setLoaded({ bytes, doc, error: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const msg =
          e instanceof Error && e.name === "PasswordException"
            ? "パスワードで保護されたPDFは扱えません"
            : e instanceof Error && e.name === "InvalidPDFException"
              ? "PDFとして読み込めませんでした"
              : e instanceof Error
                ? e.message
                : "読み込みに失敗しました";
        setLoaded({ bytes, doc: null, error: msg });
      });
    return () => {
      cancelled = true;
      if (opened) void opened.loadingTask.destroy();
    };
  }, [bytes]);

  if (!bytes) return { doc: null, error: null, loading: false };
  if (!loaded || loaded.bytes !== bytes) return { doc: null, error: null, loading: true };
  return { doc: loaded.doc, error: loaded.error, loading: false };
}
