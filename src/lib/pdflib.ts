// pdf-lib（加工専用）の薄いラッパー。すべてブラウザ内で完結する。
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFFont,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  degrees,
  rgb,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export class EncryptedPdfError extends Error {
  constructor() {
    super("パスワードで保護されたPDFは扱えません");
    this.name = "EncryptedPdfError";
  }
}

/** バイト列から pdf-lib の文書を開く。暗号化されていれば EncryptedPdfError。 */
export async function openForEdit(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (e instanceof Error && /encrypted/i.test(e.message)) throw new EncryptedPdfError();
    throw e;
  }
}

/** 複数のPDFを順番どおりに結合する */
export async function merge(files: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const bytes of files) {
    const src = await openForEdit(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const p of pages) out.addPage(p);
  }
  return out.save();
}

export type PageEdit = {
  /** 元文書での 0 始まりページ番号 */
  index: number;
  /** 元の回転に加える角度（0/90/180/270） */
  rotate: 0 | 90 | 180 | 270;
};

/**
 * ページの並び・回転を反映した新しいPDFを作る。
 * edits に含まれないページは出力されない（＝削除）。
 */
export async function rebuildPages(bytes: Uint8Array, edits: PageEdit[]): Promise<Uint8Array> {
  const src = await openForEdit(bytes);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(
    src,
    edits.map((e) => e.index),
  );
  copied.forEach((page, i) => {
    const add = edits[i].rotate;
    if (add) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + add) % 360));
    }
    out.addPage(page);
  });
  return out.save();
}

/** 1ページずつ別々のPDFに分割する */
export async function splitEveryPage(bytes: Uint8Array): Promise<Uint8Array[]> {
  const src = await openForEdit(bytes);
  const results: Uint8Array[] = [];
  for (const i of src.getPageIndices()) {
    const out = await PDFDocument.create();
    const [p] = await out.copyPages(src, [i]);
    out.addPage(p);
    results.push(await out.save());
  }
  return results;
}

// ---- 日本語フォント ----

const FONT_URL = "/fonts/NotoSansJP-Subset.ttf";
let fontBytesPromise: Promise<Uint8Array> | null = null;

/** 日本語フォントのバイト列を取得する（初回のみダウンロード） */
export function loadJapaneseFontBytes(): Promise<Uint8Array> {
  if (!fontBytesPromise) {
    fontBytesPromise = fetch(FONT_URL)
      .then((r) => {
        if (!r.ok) throw new Error("フォントを読み込めません");
        return r.arrayBuffer();
      })
      .then((b) => new Uint8Array(b));
  }
  return fontBytesPromise;
}

async function embedJapaneseFont(doc: PDFDocument): Promise<PDFFont> {
  doc.registerFontkit(fontkit);
  const bytes = await loadJapaneseFontBytes();
  return doc.embedFont(bytes, { subset: true });
}

// ---- テキスト書き込み ----

export type TextItem = {
  id: string;
  /** 0 始まりページ番号 */
  pageIndex: number;
  text: string;
  /** PDF ユーザー座標でのベースライン左端 */
  x: number;
  y: number;
  /** ページの表示回転を打ち消す角度（PDF /Rotate の値） */
  rotate: number;
  size: number;
  color: TextColor;
};

export type TextColor = "black" | "red" | "blue";

const COLORS: Record<TextColor, ReturnType<typeof rgb>> = {
  black: rgb(0, 0, 0),
  red: rgb(0.85, 0.1, 0.1),
  blue: rgb(0.1, 0.25, 0.8),
};

export async function writeTexts(bytes: Uint8Array, items: TextItem[]): Promise<Uint8Array> {
  const doc = await openForEdit(bytes);
  const font = await embedJapaneseFont(doc);
  const pages = doc.getPages();
  for (const item of items) {
    const page = pages[item.pageIndex];
    if (!page) continue;
    for (const [lineNo, line] of item.text.split("\n").entries()) {
      // 複数行は表示上の下方向へ送る。回転を考慮して送り方向を回す。
      const lead = item.size * 1.3 * lineNo;
      const rad = (item.rotate * Math.PI) / 180;
      const dx = lead * Math.sin(rad);
      const dy = -lead * Math.cos(rad);
      page.drawText(line, {
        x: item.x + dx,
        y: item.y + dy,
        size: item.size,
        font,
        color: COLORS[item.color],
        rotate: degrees(item.rotate),
      });
    }
  }
  return doc.save();
}

// ---- フォーム ----

export type FormFieldInfo =
  | { kind: "text"; name: string; value: string; multiline: boolean }
  | { kind: "checkbox"; name: string; value: boolean }
  | { kind: "radio"; name: string; value: string | null; options: string[] }
  | { kind: "dropdown"; name: string; value: string | null; options: string[] }
  | { kind: "optionlist"; name: string; value: string[]; options: string[] }
  | { kind: "other"; name: string };

export async function readFormFields(bytes: Uint8Array): Promise<FormFieldInfo[]> {
  const doc = await openForEdit(bytes);
  const form = doc.getForm();
  return form.getFields().map((f): FormFieldInfo => {
    const name = f.getName();
    if (f instanceof PDFTextField) {
      return { kind: "text", name, value: f.getText() ?? "", multiline: f.isMultiline() };
    }
    if (f instanceof PDFCheckBox) {
      return { kind: "checkbox", name, value: f.isChecked() };
    }
    if (f instanceof PDFRadioGroup) {
      return { kind: "radio", name, value: f.getSelected() ?? null, options: f.getOptions() };
    }
    if (f instanceof PDFDropdown) {
      return { kind: "dropdown", name, value: f.getSelected()[0] ?? null, options: f.getOptions() };
    }
    if (f instanceof PDFOptionList) {
      return { kind: "optionlist", name, value: f.getSelected(), options: f.getOptions() };
    }
    return { kind: "other", name };
  });
}

const MULTILINE_FONT_SIZE = 10;

/** DA 文字列（例: "/Helv 0 Tf 0 g"）のフォントサイズが 0（自動）かどうか */
function isAutoFontSize(da: string | undefined): boolean {
  if (!da) return true;
  const m = da.match(/(\d+(?:\.\d+)?)\s+Tf/);
  return !m || Number(m[1]) === 0;
}

export async function fillForm(
  bytes: Uint8Array,
  fields: FormFieldInfo[],
  flatten: boolean,
): Promise<Uint8Array> {
  const doc = await openForEdit(bytes);
  const form = doc.getForm();
  const font = await embedJapaneseFont(doc);
  for (const f of fields) {
    switch (f.kind) {
      case "text": {
        const field = form.getTextField(f.name);
        field.setText(f.value || undefined);
        // 複数行欄の「自動サイズ」は pdf-lib が極端に大きな文字を選ぶことがあるため、固定サイズにする
        if (f.multiline && isAutoFontSize(field.acroField.getDefaultAppearance())) {
          field.setFontSize(MULTILINE_FONT_SIZE);
        }
        break;
      }
      case "checkbox":
        if (f.value) form.getCheckBox(f.name).check();
        else form.getCheckBox(f.name).uncheck();
        break;
      case "radio":
        if (f.value) form.getRadioGroup(f.name).select(f.value);
        break;
      case "dropdown":
        if (f.value) form.getDropdown(f.name).select(f.value);
        else form.getDropdown(f.name).clear();
        break;
      case "optionlist":
        form.getOptionList(f.name).select(f.value);
        break;
    }
  }
  // 日本語を表示できるよう、見た目（外観ストリーム）を埋め込みフォントで作り直す
  form.updateFieldAppearances(font);
  if (flatten) form.flatten();
  return doc.save();
}
