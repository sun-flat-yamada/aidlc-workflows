# 実装計画: fork/custom-for-angular で以前から落ちているテストを直す

## 目的

`fork/custom-for-angular` で次のテストが以前から落ちている（PR 12 の説明で既知として挙げたもの）。テスト自体は弱めずに、配布物の側を直す。

1. `tests/unit/t-docs-links-reach-a-page.test.ts`
   - `docs/angular/`（PR 12 の `device-gui/`、PR 13 の OpenAPI の頁を含む）がサイトのメニュー（`zensical.toml` の `nav`）に無い。
   - 日本語の見出しへのリンクが、GitHub とサイトの両方で開かない（サイトの見出しアンカーは ASCII だけを残すため、日本語の見出しは
     アンカーが消える。リンクの側もパーセントエンコードされている）。
2. `tests/unit/t-comment-pointer-lint.test.ts`: `plugins/codebase-atlas/tools/atlas-lib.ts` のコメントが、引用の書式の例として
   行番号つきのパスを書いている。
3. `tests/integration/t188-plugin-compose.serial.test.ts` の pre-sidecar のケース。

## 方針

1. `zensical.toml` の `nav` に「Angular 版（日本語）」の節を足し、`docs/angular/` の全頁を載せる
   （手順書・装置制御 GUI ガイド・作例・キット（スキル・プロンプト・テンプレート））。
2. リンクされている日本語の見出しの末尾に明示アンカー `<a id="ascii-name"></a>` を置き（このリポジトリの既存の書き方。
   テストが「末尾に置く」ことも検査している）、リンクをその名前に書き換える。`README.ja.md` から docs への節リンクも同じ。
   リンク先の見出しが変わっていて切れていたもの（README の「デザインモックアップ」）も直す。
3. `atlas-lib.ts` のコメントを、例の文字列でなく言葉で書式を説明する形にする（`fork/custom` にも同じ失敗があるので、
   `fork/custom` へ同じ文面で別 PR を出す。取り込み時に衝突しない）。
4. t188 の pre-sidecar: 原因を調べ、テストの意図（プラグインの知識の所有の記録）を保ったまま通す。

## 変更しないもの

`core/`・`harness/`・テストの検査内容。

## 確かめ方

上の 3 つのテスト、`bun run check`、別コンテキストの反証レビュー。
