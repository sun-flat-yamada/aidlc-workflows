# 実装計画: 確認の「キャンセル」をバックエンドに伝える仕様を、装置モデルで宣言できるようにする

## 目的

Issue #19 の対応で、確認ダイアログの「キャンセル」が API を呼ぶ定義を一律にエラーにした。
しかし装置やバックエンドによっては、キャンセルされたことを通知する仕様（確認待ちの解除・操作ログへの記録など）がある。
その仕様を表せるようにしつつ、「キャンセルで確認したコマンドが送られる」危険な定義は引き続き止める。

## 方針

1. 装置モデルのコマンドに任意の `onCancel: <operationId>` を足す（`confirm: required` のコマンドだけ）。
   - コマンド自身・モデルの他のコマンド（装置を動かす操作）は指定できない。OpenAPI に無ければエラー。
   - 通知の操作は「装置を変えるがモデルのコマンドでない」警告の対象から外す。
2. UI Bindings の「キャンセル」（`cancels:`）の `call`:
   - 確認したコマンドそのもの → エラー。
   - `onCancel` が無いのに `call` がある → エラー（`onCancel` の宣言を促す）。
   - `onCancel` があるのに `call` が無い、または別の操作 → エラー。
3. 受け入れケース: `onCancel` の通知を期待するケースが無ければ警告。安全マトリクスの確認列に通知を出す。
   `angular-binding-tests` の確認キャンセルの観点に「通知だけを送る」を添える。
4. 手順書（02・05・07）・キットの雛形と skill（device-model・review）・functional-design の寄与・README・04-commands を更新。

## 確かめ方

`bun test plugins/angular/tests/plugin.test.ts`、`bun run check`、`t-docs-links-reach-a-page`。
