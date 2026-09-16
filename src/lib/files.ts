// ファイルの読み込み・保存・名前付けの小道具

export type LoadedFile = {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
};

let seq = 0;
export function newId(): string {
  seq += 1;
  return `${Date.now().toString(36)}-${seq}`;
}

export async function readFiles(list: FileList | File[]): Promise<LoadedFile[]> {
  const files = Array.from(list).filter(
    (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name),
  );
  return Promise.all(
    files.map(async (f) => ({
      id: newId(),
      name: f.name,
      size: f.size,
      bytes: new Uint8Array(await f.arrayBuffer()),
    })),
  );
}

/** Uint8Array をダウンロードさせる */
export function download(bytes: Uint8Array, filename: string, mime = "application/pdf"): void {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 即時 revoke すると一部ブラウザで失敗するため少し待つ
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "abc.pdf" + "_結合" → "abc_結合.pdf" */
export function withSuffix(name: string, suffix: string, ext = ".pdf"): string {
  const base = name.replace(/\.pdf$/i, "");
  return `${base}${suffix}${ext}`;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 大きなファイルの目安（これを超えると処理に時間がかかる旨を表示する） */
export const LARGE_FILE_BYTES = 50 * 1024 * 1024;

/**
 * "1-3, 5, 8-" のようなページ指定を 0 始まりのインデックス配列に変換する。
 * 範囲外や不正な部分は無視する。
 */
export function parsePageRanges(input: string, total: number): number[] {
  const set = new Set<number>();
  for (const part of input.split(/[,\s、]+/)) {
    if (!part) continue;
    const m = part.match(/^(\d+)?\s*[-–〜~]\s*(\d+)?$/);
    if (m) {
      const from = m[1] ? Number(m[1]) : 1;
      const to = m[2] ? Number(m[2]) : total;
      for (let p = Math.max(1, from); p <= Math.min(total, to); p++) set.add(p - 1);
    } else if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p >= 1 && p <= total) set.add(p - 1);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}
