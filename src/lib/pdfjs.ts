// pdf.js（表示専用）の薄いラッパー。
// 古めのブラウザでも動くよう legacy ビルドを使う（本体・Worker とも）。
// ブラウザでしか動かないので、呼び出し側は必ずクライアントコンポーネントから使う。
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

type PdfjsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let modPromise: Promise<PdfjsModule> | null = null;

async function pdfjs(): Promise<PdfjsModule> {
  if (!modPromise) {
    modPromise = import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      return m;
    });
  }
  return modPromise;
}

/**
 * バイト列から pdf.js の文書を開く。
 * pdf.js は渡した ArrayBuffer を Worker に転送して元を空にするため、必ずコピーを渡す。
 */
export async function openForView(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  const task = m.getDocument({
    data: bytes.slice(),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  });
  return task.promise;
}

export type RenderResult = {
  /** 表示上の幅・高さ（CSS px） */
  width: number;
  height: number;
  /** 描画に使ったビューポート（座標変換に使う） */
  viewport: ReturnType<PDFPageProxy["getViewport"]>;
};

/**
 * ページを canvas に描画する。scale は PDF ポイントに対する倍率。
 * デバイスピクセル比を考慮して内部解像度を上げ、CSS サイズは論理サイズにする。
 */
export async function renderPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  scale: number,
): Promise<RenderResult> {
  const viewport = page.getViewport({ scale });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas を取得できません");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return { width: viewport.width, height: viewport.height, viewport };
}

/** 指定幅に収まる scale を返す */
export function scaleToFitWidth(page: PDFPageProxy, targetWidth: number): number {
  const base = page.getViewport({ scale: 1 });
  return targetWidth / base.width;
}
