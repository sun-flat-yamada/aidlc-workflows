---
name: device-gui-bindings
description: Use in AI-DLC functional-design for a device-control GUI screen, to point the ## UI Bindings of frontend-components.md at the confirmed screen-to-API binding file (I-10) with bindingsFile, or, when the project has none, write the table from the design HTML, the OpenAPI, the device model and the requirements, mapping device states, interlocks, confirmations, emergency stop, stale data and in-flight lockout into enabledWhen / confirm / errors, then pass angular-bindings-check and angular-device-check with zero errors.
---

# device-gui-bindings: 装置制御の画面の UI Bindings を書き、2 つの検査を通す

## いつ使うか

- 工程 P5（AI-DLC の `functional-design`）。`angular` プラグインの Step 4a（`## UI Bindings`）の装置制御版。

## 対応表（I-10）があるとき（推奨）

P2 で確定した `docs/device-gui/bindings/<screen>.ui-bindings.yaml` が対応の正本です（skill `device-gui-bindings-draft`）。
`frontend-components.md` の `## UI Bindings` には表を写さず、指すだけにします（2 か所に書くと食い違う）。

````markdown
## UI Bindings

対応の正本は I-10 の対応表 `docs/device-gui/bindings/<screen>.ui-bindings.yaml`。ここには写さない。

```yaml
bindingsFile: docs/device-gui/bindings/<screen>.ui-bindings.yaml
```
````

- 表は人が確定した入力です。**AI は直しません。** 機能設計で変えたいところ（状態の名前、文言のキー、足りないエラーの行き先）が見つかったら、
  Assumptions に書いて質問し、人が対応表を直す（直した後は `aidlc angular-bindings-check --coverage` と CI をやり直す）。
- 部品の表・式の語彙・Messages の表・Assumptions は、これまでどおり `frontend-components.md` に書く。
- 下の「手順」の 1・2・4・5 を行う（3 は対応表の側で済んでいる）。

## 対応表が無いとき

プロジェクトが I-10 を使わない（画面が小さい、装置を変えるコマンドが無い）ときは、下の写し方で `frontend-components.md` に表を直接書きます。

## 入力

- デザイン `docs/device-gui/design/<screen>.html`（`data-ui-id` と文言）
- OpenAPI `docs/device-gui/api/*.openapi.yaml`
- 装置モデル `docs/device-gui/device/device-model.yaml`
- 要件と、P3 の `requirements.md`
- 書式の正本: `angular` プラグインの `functional-design` の Step 4a。実例: aidlc-workflows（`fork/custom-for-angular`）の `docs/angular/device-gui/example/expected-outputs/frontend-components.md`

## 決まりごと（式の語彙）

| 語 | 意味 | どこから |
| --- | --- | --- |
| `state` | 画面の状態（`loading`・`ready`・`sending`・`error`） | この表の `states` |
| `device.state` | 装置の状態 | 装置モデルの `state.source` |
| `device.stale` | 装置の状態が古い（`staleAfter` を過ぎた） | 装置モデルの `state.staleAfter` |
| `device.<項目>` | 状態の応答の項目（`device.doorClosed`） | OpenAPI の応答 |
| `form.<field>`・`form.valid` | 入力 | この表の `bind` |
| `confirming` | 開いている確認ダイアログの元の要素 | この表の `confirm` |

## 写し方（装置モデル → UI Bindings）

| 装置モデル | UI Bindings |
| --- | --- |
| `state.source`（`poll`） | 状態を表示する要素の `source: { call, poll, path }`、値 → クラスの `map` |
| `commands.<op>.allowedIn: [a, b]` | そのコマンドを呼ぶ要素の `enabledWhen` に `['a','b'].includes(device.state)`（1 つなら `device.state == 'a'`） |
| `safety` の `interlock` | `enabledWhen` に条件（`device.doorClosed`）、`errors` にその種類 |
| `confirm: required` | `on.press.confirm: { dialog: <ui-id>, message: "<一字一句>" }`、ダイアログの「実行」に `on: { press: { confirms: <要素> } }`、「キャンセル」に `cancels: <要素>`（キャンセルをバックエンドに伝えるかは、ダイアログごとに I-10 で決めた `call` に従う。装置のコマンドは呼ばない） |
| `priority: emergency` | `enabledWhen`・`confirm`・`transition` を**付けない** |
| `stale` の制約 | 非常停止以外の全コマンドの `enabledWhen` に `!device.stale`、バナーに `visibleWhen: "device.stale"` |
| `lockout` の制約 | 対象のコマンドの `on.press.transition: sending`、`enabledWhen` に `state == 'ready'` |
| `limit` の制約 | 入力の `bind`・`validate`、範囲外の文言の要素 |
| `errors` の表 | 各コマンドの `errors.<種類>: { transition, show }`。文言は Messages の表に一字一句 |

## 手順

1. 画面の状態機械（`loading → ready ⇄ sending`、`error`）を `functional-spec.md` に散文で書く。
2. `frontend-components.md` に部品の表（新規 / 流用。Angular 12 なので NgModule 宣言）、式の語彙、`## UI Bindings`、Messages の表、Assumptions を書く。
3. デザインのすべての `data-ui-id` を `elements` か `static` に入れる。
4. 2 つの検査を通す（エラー 0。警告は直すか、Assumptions に理由を書く）。
   ```bash
   aidlc angular-bindings-check <frontend-components.md> --matrix <unit の functional-design>/binding-matrix.md
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings <frontend-components.md> --matrix <unit の functional-design>/safety-matrix.md
   aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage     # 対応表があるとき: 全画面で、どの要素からも呼ばれない操作が無いか
   ```
5. ゲートに、2 つの表（`binding-matrix.md`・`safety-matrix.md`）と、人に確かめてほしい点（手順書 03 の P5「人が確かめること」の各項目に、この表のどこで確かめられるかを添える）を添えて出す。

## 守ること

- 装置モデル・デザイン・OpenAPI・対応表（I-10）を直さない。食い違いは Assumptions に書くか質問する。**安全に関わる食い違いは必ず質問**。
- 検査を通すために `enabledWhen` を形だけ書かない（`device.state` を読むが意味が違う、など）。追跡表を人が読むことを前提に、意味どおりに書く。
- 文言を作らない。無い文言は Assumptions に「要件に無い」と書いて質問する。
