---
name: device-gui-design-ui-ids
description: Use when a designer's static dashboard HTML for a device-control GUI needs data-ui-id attributes (or when asked to review them), to propose stable kebab-case ui-ids for every element the implementation must reproduce and tests must find, as a diff for a person to approve, following the repeated-row, dialog and naming rules.
---

# device-gui-design-ui-ids: デザイン HTML に data-ui-id の案を付ける

## いつ使うか

- 工程 P2。デザイナーの静的 HTML（`docs/device-gui/design/<screen>.html`）に `data-ui-id` が無い・足りないとき。
- 既存の ID の点検を頼まれたとき。

## 付ける要素

| 付ける | 例 |
| --- | --- |
| 押す・入力する要素 | ボタン、トグル、入力欄、選択肢 |
| 値を表示する要素 | 装置状態のバッジ、温度、カウンタ、扉の表示、時刻 |
| 条件で出る要素 | 確認ダイアログとその「実行」「キャンセル」、通信途絶のバナー、エラー文言、空の一覧の表示 |
| 一覧 | 一覧の入れ物（`alarm-list`）と代表の 1 行（`alarm-row`） |
| 画面の外枠 | 画面全体（`<screen>-page`。UI Bindings の `static:` に入れる） |

付けない: 純粋な装飾（区切り線・アイコンだけの飾り）、2 行目以降のサンプル行、レイアウトだけの `div`。

## 名前の規則

- 形は `^[a-z][a-z0-9-]*$`。**全画面を通じて一意**（別の画面と同じ名前にしない。必要なら画面名を前に付ける）。
- `<対象>-<種類>`: `start-button`・`setpoint-input`・`setpoint-error`・`device-state-badge`・`chamber-temp`・`door-indicator`・`stale-banner`・`alarm-list`・`alarm-row`・`alarm-empty`。
- 確認ダイアログは `<操作>-confirm`、ボタンは `<操作>-confirm-ok`・`<操作>-confirm-cancel`。
- 表示名（日本語の文言）や位置（`left-button`）で名付けない。文言が変わっても ID は変わらない。
- 既にある ID は変えない（ケースとコードが参照している）。変えるべきと思ったら理由を添えて質問する。

## 手順

1. HTML を読み、上の表に当たる要素を列挙する。要件（I-01）と装置モデル（I-04）のコマンドから、**画面にあるべきなのに HTML に無い要素**（例: 非常停止ボタン、通信途絶のバナー、確認ダイアログ）も挙げる。
2. 次の 3 つを出す。
   - 要素の表: `ui-id` | 要素（タグとクラス） | 文言 | 種類の見込み（`button`・`indicator`・`text`・`input`・`list`・`container`） | 関係するコマンドまたは表示の元（`operationId`）
   - HTML の差分（`data-ui-id="..."` を足すだけ。構造・クラス・文言は変えない）
   - 質問: HTML に無いが要る要素、文言がダミーに見えるもの、繰り返し要素の扱い
3. 人が承認したら差分を当てる。当てた後、同じ ID が 2 つ無いことを確かめる（`grep -o 'data-ui-id="[^"]*"' <file> | sort | uniq -d` が空）。

## 守ること

- 文言・構造・CSS を変えない（デザインの持ち主はデザイナー）。足すのは `data-ui-id` だけ。
- 一覧の 2 行目以降に ID を付けない（重複は `angular-bindings-check` のエラー）。
- 画面に無い要素を勝手に HTML へ足さない。質問にする（デザイナーが足す）。
