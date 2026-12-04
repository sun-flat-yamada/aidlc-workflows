# 画面と API の対応表（I-10）の置き場所

`<screen>.ui-bindings.yaml` を 1 画面 1 つ置きます。画面の要素（デザインの `data-ui-id`）ごとに、
呼ぶ API の操作（`operationId`）、表示する項目（`source.path`）、押せる装置状態（`enabledWhen`）、確認ダイアログ（`confirm`）を書く、**対応の正本**です。
規則（手順書 02 §10 の要約）:

- 書式は `angular` プラグインの UI Bindings と同じ（雛形 [ui-bindings.template.yaml](ui-bindings.template.yaml)、実例は手順書の `example/docs/device-gui/bindings/`）。
- デザインのすべての `data-ui-id` を `elements` か `static` に入れる。押せる要素は `elements` に入れ、`on`（ボタン）か `bind`（入力）を書く。
- OpenAPI のすべての操作を、どこかの要素から呼ぶ。画面に出さない操作は `unbound: { <operationId>: <理由> }` に書く。
- 装置を変えるコマンドは、装置モデルの `allowedIn`・`confirm`・`safety` を `enabledWhen`・`confirm`・`transition: sending` に写す。非常停止には何も付けない。
- 機能設計（P5）の `frontend-components.md` は、この表を写さず `bindingsFile: docs/device-gui/bindings/<screen>.ui-bindings.yaml` で指す。

## 作り方

1. デザイン HTML に `data-ui-id` を付ける（skill `device-gui-design-ui-ids`。`aidlc angular-ui-ids` が属性だけを足す）。
2. skill `device-gui-bindings-draft` に、デザイン・OpenAPI・装置モデル・要件からたたき台を作らせる。根拠は `x-draft-source`、
   人が決めることは `x-review` に入る。
3. 人が答える表を書き出し、装置担当・要件担当・安全の責任者が答える。AI が答えを反映し、答えのある `x-review` だけを消す。
   ```bash
   aidlc angular-bindings-check docs/device-gui/bindings/<screen>.ui-bindings.yaml --review docs/device-gui/bindings/bindings-review.md
   ```
4. 全画面を一度に確かめる（CI と同じ）。エラー 0 で確定。
   ```bash
   aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage --matrix /tmp/binding-matrix.md
   ```
5. テストの観点を作る（P6）: `aidlc angular-binding-tests docs/device-gui/bindings/*.ui-bindings.yaml --model docs/device-gui/device/device-model.yaml --out <出力先>`。
