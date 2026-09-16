"use client";

import { useCallback, useRef, useState } from "react";
import { readFiles, type LoadedFile } from "@/lib/files";

type Props = {
  multiple?: boolean;
  /** 読み込み後に呼ばれる。PDF 以外は除外済み。 */
  onFiles: (files: LoadedFile[]) => void;
  /** 見出し。省略時は multiple に応じた既定文 */
  label?: string;
  /** 既にファイルがある状態で追加用に使うときの控えめ表示 */
  compact?: boolean;
};

export default function DropZone({ multiple = false, onFiles, label, compact = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);

  const handle = useCallback(
    async (list: FileList | null) => {
      if (!list || list.length === 0) return;
      setReading(true);
      try {
        const files = await readFiles(list);
        if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
      } finally {
        setReading(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [multiple, onFiles],
  );

  const text = label ?? (multiple ? "PDFをここにドロップ、またはクリックして選択（複数可）" : "PDFをここにドロップ、またはクリックして選択");

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void handle(e.dataTransfer.files);
      }}
      className={[
        "flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed text-center transition-colors",
        compact ? "px-4 py-3 text-sm" : "px-6 py-16",
        over ? "border-accent bg-accent/5" : "border-line bg-panel hover:border-ink-muted",
      ].join(" ")}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple={multiple}
        className="hidden"
        onChange={(e) => void handle(e.target.files)}
      />
      <span className={compact ? "text-ink-muted" : "text-ink"}>{reading ? "読み込み中…" : text}</span>
    </div>
  );
}
