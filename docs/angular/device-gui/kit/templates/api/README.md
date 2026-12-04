# REST API 仕様（OpenAPI）の置き場所

`<device>-api.openapi.yaml` を置きます。規則（手順書 02 §5 の要約）:

- 全操作に一意の `operationId`。装置を変える操作（POST / PUT / PATCH / DELETE）と状態を読む操作（GET）を分ける。
- 受付だけを返すコマンドは `202` と受付の応答。完了は状態の GET で確かめると書く。
- 装置が返すエラーのステータスをすべて書き、本文は共通の形（`code`・`message`・`fieldErrors`）。`code` の値を列挙する。
- 設定値の範囲・単位・刻みは schema（`minimum`・`maximum`・`multipleOf`・`enum`・`description`）に。
- `servers.url` にベースパス。画面に結び付けない共通の操作には `x-ui-binding: shared`。
- 点検は skill `device-gui-openapi-review`。

## OpenAPI がまだ無いとき（たたき台）

元データ（コマンド一覧・表・メモ・既存のサービス・実機の応答）を `sources/` に置き（[sources/README.md](sources/README.md)）、
skill `device-gui-openapi-draft` にたたき台を作らせます。たたき台には、根拠（`x-draft-source`）と、人が決めること（`x-review`）が入ります。

```bash
aidlc angular-openapi-check docs/device-gui/api/<device>-api.openapi.yaml --review docs/device-gui/api/openapi-review.md
```

`x-review` が 1 つでも残っている間は、この検査と `aidlc angular-device-check` がエラーになり、入力の準備完了（DoR）を通りません。
装置担当が `openapi-review.md` に答え、文書を直して印を消します。
