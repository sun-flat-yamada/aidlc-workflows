# 実装計画: 非常停止の要求を、時間切れや画面の破棄で中止しない（#42）

## 目的

PR #30 で `04-angular12.ja.md` の非常停止の例に `timeout(ESTOP_TIMEOUT_MS)` と `takeUntil(this.destroy$)` を足した。
どちらも購読を外し、`HttpClient` は購読が外れると送信中の要求を中止する。非常停止は GUI の側から取り消してはいけない（SAF-003）。

## 方針

1. `04-angular12.ja.md`: 非常停止の要求には `timeout`・`takeUntil` を付けない。応答が遅いときの知らせは、要求とは別の `timer` で出し、
   応答が来たら取り消す。しきい値は装置モデルの `timing.commandAck`（例の装置モデルにある値）から取る。定義の無い `ESTOP_TIMEOUT_MS` を消す。
2. `05-device-patterns.ja.md` の DP-05 の実装の行とテスト観点のひな形に「画面の破棄・時間切れで要求を中止しない」を足す。
3. キット: skill `device-gui-angular12-impl`、`templates/project-memory.md` の禁止事項、`device-gui-review` の確認項目に同じことを足す。
   雛形の装置モデルの `timing` に `commandAck` を足す。

## 確かめ方

`bun test plugins/angular/tests/`（例とキットの検査）、`bash tests/run-tests.sh --unit --filter t-docs-links-reach-a-page`。
