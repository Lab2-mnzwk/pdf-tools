# PDF Tools

PDFの表示・結合・ページ編集・書き込み・フォーム入力をブラウザ内で行うツール。
処理はすべてクライアント側で完結し、ファイルはサーバーに送信されない。

## 機能

| ツール | できること |
| --- | --- |
| 表示 | ページ送り・拡大縮小・幅に合わせる（←→キーでページ送り） |
| 結合 | 複数PDFを並べ替えて1つに結合 |
| ページ編集 | サムネイルで選択 → 抽出・削除・右90°回転・ドラッグで並べ替え、1ページずつ分割（ZIP） |
| 書き込み | クリックした位置に日本語テキストを配置（大きさ・色・複数行・ドラッグ移動）。回転ページにも正しい向きで書き込む |
| フォーム | テキスト・チェックボックス・ラジオ・ドロップダウン・リストに記入。固定（flatten）も可 |

元のファイルは変更しない。出力は常に `元の名前_結合.pdf` のような新しいファイル。

## 技術

- Next.js（App Router）/ TypeScript / Tailwind CSS v4
- 表示: [pdf.js](https://mozilla.github.io/pdf.js/)（legacy ビルド。CMap・標準フォント・wasm は `public/pdfjs` から配信）
- 加工: [pdf-lib](https://pdf-lib.js.org/) + `@pdf-lib/fontkit`
- ZIP: jszip（分割時のみ動的読み込み）
- 日本語フォント: Noto Sans JP Regular（SIL OFL）を CP932 相当の文字集合にサブセット化した `public/fonts/NotoSansJP-Subset.ttf`（約2.9MB、書き込み・フォーム保存時に初回だけ取得）

## 開発

```bash
npm install      # postinstall で public/pdfjs にアセットをコピー
npm run dev
npm run build
npm run lint
```

`public/pdfjs` は生成物なので Git 管理外。`scripts/copy-pdfjs-assets.mjs` が `npm install` 時に作る。

## 設計上の決めごと

- サーバー処理を持たない。大きなファイルの上限はブラウザのメモリで決まる（50MB超で注意表示）。
- 表示している情報と出力の実態を一致させる。実装していない機能は画面に出さない。
- 状態はツールごとに独立。ツールを切り替えると読み込んだファイルは破棄される。

## 既知の注意点・学び

- **フォントのグリフ境界**: `@pdf-lib/fontkit` のサブセット化は、`loca` を短形式で書くときグリフ長が偶数であることを前提にしている。奇数長のグリフを含むフォントを `subset: true` で埋め込むと一部の文字が欠ける（`前` `本` だけ出る、といった症状）。同梱フォントは fontTools で `glyf.padding = 4` にして回避済み。フォントを差し替えるときは同じ処理を通すこと。
- **pdf.js のビルド**: 通常ビルドは `Map.prototype.getOrInsertComputed` など新しい API を前提にしており、少し古いブラウザで落ちる。legacy ビルドを使っている。
- **複数行フォーム欄の自動サイズ**: pdf-lib は自動サイズ（`0 Tf`）の複数行欄で極端に大きな文字を選ぶことがあるため、自動サイズの複数行欄だけ 10pt に固定している。明示サイズのある欄はそのまま。
- **パスワード付きPDF**: 扱わない（エラー表示）。

## フォントの再生成

```python
from fontTools import subset
from fontTools.ttLib import TTFont
chars = set()
for c in range(0x20, 0x10000):
    try: chr(c).encode("cp932"); chars.add(c)
    except Exception: pass
f = TTFont("NotoSansJP-Regular.ttf")
opts = subset.Options(); opts.layout_features = ["*"]; opts.name_IDs = ["*"]; opts.notdef_outline = True; opts.glyph_names = False; opts.hinting = False
s = subset.Subsetter(opts); s.populate(unicodes=chars); s.subset(f)
f["glyf"].padding = 4   # 重要（上記の注意点）
f.save("public/fonts/NotoSansJP-Subset.ttf")
```
