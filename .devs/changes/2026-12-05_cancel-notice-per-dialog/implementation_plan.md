# 実装計画: 確認の「キャンセル」をバックエンドに伝えるかを、画面と API の対応表（UI Bindings）でダイアログごとに決める

前の変更（`2026-12-05_cancel-notice`、#23）で装置モデルに入れた `onCancel` を、対応表での決定に置き換える。

## 目的

Issue #19 の対応で、確認ダイアログの「キャンセル」が API を呼ぶ定義を一律にエラーにした。
しかし装置やバックエンドによっては、キャンセルされたことを通知する仕様（確認待ちの解除・操作ログへの記録など）がある。
それは常にではなく、デザインが作った HTML の操作仕様とバックエンドの OpenAPI を紐づけていく中で、ダイアログごとに決まる。
その決定を表せるようにしつつ、「キャンセルで装置が動く」危険な定義は引き続き止める。

## 方針

1. 決める場所は UI Bindings（I-10）の「キャンセル」（`cancels:`）の `call`。装置モデルには書かない（コマンドに固定しない）。
2. `angular-device-check` の Level 3:
   - 「キャンセル」が確認したコマンドそのものを呼ぶ → エラー。
   - 「キャンセル」がモデルの他のコマンド（装置を動かす操作）を呼ぶ → エラー。
   - それ以外の操作は、そのダイアログのキャンセルの通知として受け入れる。通知の操作は
     「装置を変えるがモデルのコマンドでない」警告の対象から外す。
3. 受け入れケース: 通知を期待するケースが無ければ警告。安全マトリクスの確認列に通知を出す。
   `angular-binding-tests` の確認キャンセルの観点に「通知だけを送る」を、そのダイアログの `call` から添える。
4. キット: skill `device-gui-bindings-draft` に決め方（デザインの操作仕様と OpenAPI の通知の操作が揃えば `call` と `x-draft-source`、
   揃わなければ `x-review`（`safety: true`））、雛形 `ui-bindings.template.yaml` に書き方。
   手順書（02・05・07）・skill（bindings・review）・functional-design の寄与・README・04-commands も揃える。

## 確かめ方

`bun test plugins/angular/tests/plugin.test.ts`、`bun run check`、`t-docs-links-reach-a-page`。
