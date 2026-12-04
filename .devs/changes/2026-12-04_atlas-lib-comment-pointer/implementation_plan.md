# 実装計画: codebase-atlas プラグインのコメントが行番号の指し方の検査に掛かるのを直す

## 目的

`tests/unit/t-comment-pointer-lint.test.ts` が `plugins/codebase-atlas/tools/atlas-lib.ts` で落ちている。
引用の書式を説明するコメントが、例として行番号つきのパスを書いているため、行を指すコメントと区別できない。

## 方針

コメントを、例の文字列でなく言葉で書式を説明する形に書き換える（コードは変えない）。
`fork/custom-for-angular` にも同じ失敗があり、同じ文面で直す（取り込み時に衝突しない）。

## 変更しないもの

`core/`・`harness/`・テストの検査内容・`atlas-lib.ts` の振る舞い。

## 確かめ方

`bun test tests/unit/t-comment-pointer-lint.test.ts`、`bun test plugins/codebase-atlas/tests`、`bun run lint`。
