---
name: device-gui-openapi-review
description: Use when reviewing or preparing the OpenAPI document of a device REST API for a device-control GUI (input readiness, contract design), to find missing operationIds, undeclared error statuses and error codes, missing value ranges, unclear async command semantics, and mismatches with captured device responses and the device model, reported as questions for the device owner, never silently fixed.
---

# device-gui-openapi-review: 装置の OpenAPI を点検し、質問の形で返す

## いつ使うか

- 工程 P2（入力の準備）と P4（`contract-design`）。
- OpenAPI が更新されたとき。

## 入力

- `docs/device-gui/api/*.openapi.yaml`
- `docs/device-gui/device/device-model.yaml`（あれば）
- `docs/device-gui/api/examples/*.json`（実機の応答サンプル。あれば）
- 要件 `docs/device-gui/requirements/*.md`

文書に `x-review` が残っているときは、まだたたき台です（skill `device-gui-openapi-draft`）。点検の前に `aidlc angular-openapi-check <file> --review <out.md>` の表を人に返し、答えを待ちます。
OpenAPI がまだ無いときは、この skill ではなく `device-gui-openapi-draft` を使います。

## 点検の項目

| # | 点検 | 見つけたら |
| --- | --- | --- |
| 0 | `aidlc angular-openapi-check` のエラーが 0（`operationId` の有無・重複、応答、`x-review`）。警告を下の各項目の材料にする | 出力をそのまま添える |
| 1 | 全操作に一意の `operationId` がある | 無い操作を列挙し、名前の案（動詞 + 対象、camelCase）を添えて質問 |
| 2 | 装置を変える操作（POST / PUT / PATCH / DELETE）と状態を読む操作（GET）が分かれている。状態の GET がある | 無ければ「GUI は装置状態をどこで読むか」を質問 |
| 3 | 書き込み系の操作が、装置が返しうるエラーをすべて宣言している（400・409・503・404 など） | 宣言の無いステータスを質問（実機の応答サンプルに出ていれば根拠に添える） |
| 4 | エラー本文の形が共通で、`code` の値が列挙されている（`INTERLOCK_DOOR_OPEN`・`STATE_CONFLICT`・`BUSY`…） | 同じ 409 で意味が違うもの（インターロックと状態の不一致）の見分け方を質問 |
| 5 | 非同期のコマンドの意味が書かれている（202 は受付であって完了ではない／完了はどこで分かるか） | 書かれていなければ質問 |
| 6 | 設定値の範囲・単位・刻みが schema にある（`minimum`・`maximum`・`multipleOf`・`enum`・`description` の単位） | 無い値を列挙して質問 |
| 7 | `servers.url` にベースパスがある | 無ければ質問 |
| 8 | 実機の応答サンプルと schema が合う（必須項目・型・列挙値・余分な項目） | 食い違いを 1 件ずつ、サンプルのファイル名と schema の位置で示す |
| 9 | 装置モデルのコマンドがすべて `operationId` にあり、装置を変える操作がすべてモデルのコマンドにある | `aidlc angular-device-check <model>` の Level 2 の結果を添える |
| 10 | 装置モデルのエラー表の HTTP ステータスを、どれかの操作が宣言している | 同上 |
| 11 | 画面に結び付けない全画面共通の操作に `x-ui-binding: shared` がある | 候補を挙げる |

## 出力

```markdown
## OpenAPI 点検 <ファイル> <日付>

| # | 場所（path と method） | 見つけたこと | 質問・案 | 安全に関わる |
| --- | --- | --- | --- | --- |
| 3 | POST /device/run/start | 503 の宣言が無いが、examples/startRun-503.json がある | 503 を宣言してよいか | はい |
```

最後に `aidlc angular-device-check` と `aidlc angular-bindings-check`（UI Bindings があれば）の結果の要約を添える。

## 守ること

- OpenAPI を自分で直さない。直すのは装置の実際を知る人（直す差分の案を出すのは可）。
  例外は、skill `device-gui-openapi-draft` のたたき台に、人が `openapi-review.md` で答えた内容を反映するときだけ（答えの無いことは直さない）。
- 実機の応答サンプルと OpenAPI が食い違うとき、どちらが正しいかを決めない。質問にする。
- 「安全に関わる」列が「はい」のものを先頭に並べる。
