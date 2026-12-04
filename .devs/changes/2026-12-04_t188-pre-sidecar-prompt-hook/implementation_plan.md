# 実装計画: t188 の pre-sidecar のケースを、人の在席ガードを入れたままでも通るようにする

## 目的

`tests/integration/t188-plugin-compose.serial.test.ts` の「pre-sidecar plugin knowledge ownership ...」は、
`tests/run-tests.sh` の既定（fixture プロファイル。人の在席ガードを切る）でだけ通り、`bun test` 直接や
`--production-guards`（upstream の nightly が使う設定）では落ちる。新しいプロジェクトで人のメッセージが一度も
記録されないまま `next` を呼ぶため、エンジンが「フックが動いていない」と止める（`kind: print`）のが原因。

## 方針

テストの検査内容は変えない。`next` の前に、実際のチャットと同じく Claude Code のプロンプトフック
（`aidlc.ts engine hook record-human-turn`、UserPromptSubmit）を通す。ガードは切らない。
`fork/custom-for-angular` にも同じ文面で入れる（取り込み時に衝突しない）。upstream への還元候補。

## 変更しないもの

`core/`・`harness/`・他のテスト。

## 確かめ方

`bash tests/run-tests.sh --integration --no-llm --filter t188-plugin-compose` を fixture と `--production-guards` の両方で。
