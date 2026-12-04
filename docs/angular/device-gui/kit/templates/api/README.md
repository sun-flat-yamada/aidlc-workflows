# REST API 仕様（OpenAPI）の置き場所

`<device>-api.openapi.yaml` を置きます。規則（手順書 02 §5 の要約）:

- 全操作に一意の `operationId`。装置を変える操作（POST / PUT / PATCH / DELETE）と状態を読む操作（GET）を分ける。
- 受付だけを返すコマンドは `202` と受付の応答。完了は状態の GET で確かめると書く。
- 装置が返すエラーのステータスをすべて書き、本文は共通の形（`code`・`message`・`fieldErrors`）。`code` の値を列挙する。
- 設定値の範囲・単位・刻みは schema（`minimum`・`maximum`・`multipleOf`・`enum`・`description`）に。
- `servers.url` にベースパス。画面に結び付けない共通の操作には `x-ui-binding: shared`。
- 点検は skill `device-gui-openapi-review`。
