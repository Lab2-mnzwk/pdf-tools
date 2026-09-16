"use client";

import { useEffect, useState } from "react";
import DropZone from "@/components/DropZone";
import { FileLine, Notice, Spinner, errorMessage } from "@/components/ui";
import { download, withSuffix, type LoadedFile } from "@/lib/files";
import { fillForm, readFormFields, type FormFieldInfo } from "@/lib/pdflib";

export default function FormTool() {
  const [file, setFile] = useState<LoadedFile | null>(null);
  // どのファイルに対する読み取り結果かを一緒に持つ（ファイルが変わった直後は読み取り中）
  const [read, setRead] = useState<{ file: LoadedFile; fields: FormFieldInfo[] | null; error: string | null } | null>(null);
  const fields = read && read.file === file ? read.fields : null;
  const loadError = read && read.file === file ? read.error : null;
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    readFormFields(file.bytes)
      .then((f) => !cancelled && setRead({ file, fields: f, error: null }))
      .catch((e: unknown) => !cancelled && setRead({ file, fields: null, error: errorMessage(e) }));
    return () => {
      cancelled = true;
    };
  }, [file]);

  const update = (name: string, patch: Partial<FormFieldInfo>) =>
    setRead((prev) =>
      prev && prev.fields
        ? { ...prev, fields: prev.fields.map((f) => (f.name === name ? ({ ...f, ...patch } as FormFieldInfo) : f)) }
        : prev,
    );

  const save = async () => {
    if (!file || !fields) return;
    setBusy(true);
    setError(null);
    try {
      const out = await fillForm(file.bytes, fields, flatten);
      download(out, withSuffix(file.name, "_入力"));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!file) return <DropZone onFiles={(f) => setFile(f[0])} />;

  const editable = fields?.filter((f) => f.kind !== "other") ?? [];
  const others = fields?.filter((f) => f.kind === "other") ?? [];

  return (
    <div className="space-y-3">
      <FileLine name={file.name} size={file.size} onClear={() => setFile(null)} />
      {!fields && !loadError && <Spinner label="入力欄を読み取り中…" />}
      {loadError && <Notice kind="error">{loadError}</Notice>}

      {fields && fields.length === 0 && (
        <Notice>このPDFには入力欄（フォームフィールド）がありません。文字を書き込むには「書き込み」を使ってください。</Notice>
      )}

      {editable.length > 0 && (
        <>
          <p className="text-sm text-ink-muted">{editable.length}個の入力欄があります。項目名はPDFに設定されているものをそのまま表示しています。</p>
          <div className="divide-y divide-line rounded-md border border-line">
            {editable.map((f) => (
              <div key={f.name} className="grid gap-1 px-3 py-2 sm:grid-cols-[minmax(120px,1fr)_2fr] sm:items-center sm:gap-4">
                <label htmlFor={`f-${f.name}`} className="break-all text-sm">
                  {f.name}
                </label>
                <Field field={f} onChange={(patch) => update(f.name, patch)} />
              </div>
            ))}
          </div>
          {others.length > 0 && (
            <p className="text-xs text-ink-muted">このツールで扱えない項目（署名欄など）: {others.map((o) => o.name).join("、")}</p>
          )}
          {error && <Notice kind="error">{error}</Notice>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" onClick={save} disabled={busy}>
              入力内容を書き込んでダウンロード
            </button>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
              入力欄を固定する（以後編集できなくなる）
            </label>
            {busy && <Spinner />}
          </div>
        </>
      )}
    </div>
  );
}

function Field({ field, onChange }: { field: FormFieldInfo; onChange: (patch: Partial<FormFieldInfo>) => void }) {
  const id = `f-${field.name}`;
  switch (field.kind) {
    case "text":
      return field.multiline ? (
        <textarea id={id} value={field.value} rows={3} onChange={(e) => onChange({ value: e.target.value })} className="input w-full" />
      ) : (
        <input id={id} value={field.value} onChange={(e) => onChange({ value: e.target.value })} className="input w-full" />
      );
    case "checkbox":
      return (
        <input id={id} type="checkbox" checked={field.value} onChange={(e) => onChange({ value: e.target.checked })} className="size-4 justify-self-start" />
      );
    case "radio":
      return (
        <div className="flex flex-wrap gap-3 text-sm">
          {field.options.map((o) => (
            <label key={o} className="flex items-center gap-1">
              <input type="radio" name={id} checked={field.value === o} onChange={() => onChange({ value: o })} />
              {o}
            </label>
          ))}
        </div>
      );
    case "dropdown":
      return (
        <select id={id} value={field.value ?? ""} onChange={(e) => onChange({ value: e.target.value || null })} className="input w-full">
          <option value="">（未選択）</option>
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case "optionlist":
      return (
        <select
          id={id}
          multiple
          value={field.value}
          onChange={(e) => onChange({ value: Array.from(e.target.selectedOptions).map((o) => o.value) })}
          className="input w-full"
          size={Math.min(6, field.options.length)}
        >
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    default:
      return null;
  }
}
