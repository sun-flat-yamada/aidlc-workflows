---
name: device-gui-bindings-draft
description: Use in P2 of a device-control GUI, once the design HTML carries data-ui-id and the OpenAPI and device model exist, to draft the screen-to-API binding file docs/device-gui/bindings/<screen>.ui-bindings.yaml (element to operationId, displayed field, enabling device states, confirm dialog), recording where each part came from (x-draft-source) and marking every undecided point for a person (x-review) instead of guessing, checked with aidlc angular-bindings-check --review.
---

# device-gui-bindings-draft: 画面と API の対応表のたたき台を作る

## いつ使うか

- 工程 P2（入力の準備）。デザイン HTML に `data-ui-id` が付き（skill `device-gui-design-ui-ids`）、OpenAPI（I-03）と装置モデル（I-04）があるとき。
- デザイン・OpenAPI・装置モデルが変わり、対応表を足す・直すとき（変わったところだけ、印を付けて足す）。

**これは下書きです。** 装置担当・要件担当・安全の責任者が `x-review` に答え、印をすべて消して初めて I-10 の入力になります。
機能設計（P5）では、この表を正本として使います（`frontend-components.md` は `bindingsFile:` で指すだけ）。

## 入力

| 入力 | 取ること |
| --- | --- |
| デザイン `docs/device-gui/design/<screen>.html`・`.css` | 要素の `data-ui-id`・種類・文言、状態のクラス（`badge--running`）、ダイアログの文言 |
| OpenAPI `docs/device-gui/api/*.openapi.yaml` | `operationId`、応答の項目（`source.path`）、本文の項目（`request`）、エラーのステータス |
| 装置モデル `docs/device-gui/device/device-model.yaml` | 状態の読み方（`state.source`）、コマンドの `allowedIn`・`confirm`・`priority`・`safety`、エラー表、`timing` |
| 要件 `docs/device-gui/requirements/*.md` | 画面の範囲、`FR-*`、文言 |
| 書式の正本 | `angular` プラグインの UI Bindings（`functional-design` の Step 4a）、雛形 `docs/device-gui/bindings/ui-bindings.template.yaml` |

OpenAPI か装置モデルにまだ `x-review` が残っていても下書きは作れます（その印に関わるところに、こちらでも `x-review` を付ける）。

## 手順

1. **要素を並べる**: HTML の `data-ui-id` をすべて挙げる（`aidlc angular-ui-ids <html> --list`）。押せる要素は `elements` に、押さず値も出さない要素は `static` に入れる。
2. **表示を書く**: 値を出す要素に `source: { call, poll, path }`。`call` は装置モデルの `state.source` か OpenAPI の GET、`poll` は `timing`、`path` は応答の項目。
   値ごとの見た目は `map`（CSS にあるクラスだけ。足りない値は `x-review`）。
3. **コマンドを書く**: 装置モデルのコマンドを呼ぶ要素に、手順書 05 の写し方（skill `device-gui-bindings` の表と同じ）で書く。
   - `allowedIn` → `enabledWhen` に `device.state`、`stale` の制約 → `!device.stale &&`、`lockout` → `state == 'ready'` と `transition: sending`、`interlock` → 条件（`device.doorClosed`）と `errors`。
   - `confirm: required` → `confirm: { dialog, message }`（文言はデザインのダイアログから一字一句）と、ダイアログの `confirms`・`cancels`。
   - **キャンセルをバックエンドに伝えるか**はダイアログごとに決める（装置モデルには書かない）。デザインのダイアログの操作仕様（「キャンセルを記録する」「確認待ちを解除する」等）と、
     OpenAPI にキャンセルの通知の操作（装置を動かさない操作）があるかを突き合わせ、両方が揃えば「キャンセル」に `call: <通知の operationId>` と `x-draft-source` を付ける。
     片方しか無い・読み取れないときは `call` を書かずに `x-review`（`safety: true`）で聞く。確認したコマンドそのものや他の装置コマンドは呼ばない（検査のエラー）。
   - `priority: emergency` → `enabledWhen`・`visibleWhen`・`confirm`・`transition` を付けない。
   - エラー表の種類ごとに `errors.<種類>`。文言のキーは `message.<名前>`。
4. **使わない操作を書く**: OpenAPI の操作のうち、どの要素からも呼ばないものを `unbound: { <operationId>: "<理由>" }` に書く。理由が分からなければ `x-review`。
5. **根拠を付ける**: 画面と、元データから作った各要素に `x-draft-source`（ファイルと位置。`"device-model.yaml commands.startRun"`）。
6. **決めることに印を付ける**: 下の「印の付け方」。安全に関わるもの（装置状態の条件・確認・非常停止・通信途絶・二重送信・範囲）は `safety: true`。
7. **検査して、答える表を書き出す**:
   ```bash
   aidlc angular-bindings-check docs/device-gui/bindings/<screen>.ui-bindings.yaml --review docs/device-gui/bindings/bindings-review.md
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings docs/device-gui/bindings/<screen>.ui-bindings.yaml
   ```
   - `x-review` 以外のエラー（ID の過不足、`on` の無いボタン、契約に無い `operationId`、状態条件や確認の欠け）は 0 にする。
   - `x-review` の数だけエラーが出るのは正しい（下書きが確定扱いされないため）。
8. **人に出す**: 下の「出力」の形で止まる。
9. **答えを反映する**: 人が `bindings-review.md` の「Answer」欄に答えたら、まずその表を答えた人の名前と日付を添えてコミットするよう頼む。
   そのうえで表を直し、**答えのある項目の `x-review` だけ**を消して 7 をやり直す。全部消えたら、全画面で網羅を確かめる。
   ```bash
   aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage
   ```

## 印の付け方

```yaml
      alarm-ack-button:
        kind: button
        x-draft-source: "REQ-DASH AC-08-2、device-model.yaml commands.ackAlarms（allowedIn: any）"
        enabledWhen: "!device.stale && state == 'ready'"
        x-review:
          question: "未確認の警報が無いとき「すべて確認」を押せなくするか（要件は送る ID だけを決めている）"
          options: ["押せなくする（alarms.unacknowledged.length > 0 を条件に足す）", "押せるが何も送らない"]
          owner: 要件担当
```

- `x-review` は、問題の要素・画面・アクション（`on.press`）の**中**に付ける。`screens:` や `elements:` の直下に ID のように置かない（検査のエラー）。
- 1 つの要素に 1 つ。文字列 1 つでもよい。文字列は必ず引用符で囲む（` #` から後がコメントになり、印が空になる）。
- `question` は、決める人が 1 回で答えられる形で。分かっていること（どの資料のどこに何があるか）を添える。`options` は候補があるときだけ。
- 推測で値を入れたまま印だけ付けない。値が無ければ、その項目を省くか（`map` の足りない値、`show` の文言）、分かる範囲だけ書いて印を付ける。
- 実例: aidlc-workflows（`fork/custom-for-angular`）の `docs/angular/device-gui/example/expected-outputs/ui-bindings-draft.yaml`（印 5 件、安全 1 件）。

## 出力

1. `docs/device-gui/bindings/<screen>.ui-bindings.yaml`（たたき台）
2. `docs/device-gui/bindings/bindings-review.md`（`--review` が書く、人が答える表。安全に関わるものが先頭）
3. チャットへの報告:

```markdown
## 対応表のたたき台 <screen> <日付>

- 要素: 24（コマンド 7、表示 6、ダイアログ 6、そのほか 5）。使わない操作: 0
- 決めてほしいこと: 5 件（安全に関わる 1 件）→ bindings-review.md
- 検査: angular-bindings-check のエラーは x-review の 5 件だけ。angular-device-check も x-review の 5 件だけ
```

## 守ること

- デザイン・OpenAPI・装置モデル・要件を直さない。食い違いは `x-review` にする（**安全に関わる食い違いは必ず**）。
- 検査を通すために条件を形だけ書かない（`device.state` を読むが意味が違う、など）。安全の責任者が `binding-matrix.md` を読む前提で、意味どおりに書く。
- 文言を作らない。デザイン・エラー表・要件に無い文言は `x-review`。
- 確定の判断（`x-review` を消す）を AI だけでしない。消すのは人の答えを表に反映したときだけで、答えた人と日付を報告に書く。

## 次の工程

- 確定した対応表は、P5 の skill `device-gui-bindings` が使い（`frontend-components.md` の `## UI Bindings` に `bindingsFile:`）、
  P6 で `aidlc angular-binding-tests` がテストの観点を作る。CI（`docs/device-gui/ci/device-gui-checks.sh`）が網羅を確かめ続ける。
