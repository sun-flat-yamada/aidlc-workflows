---
name: device-gui-design-ui-ids
description: Use when a designer's static dashboard HTML for a device-control GUI has no data-ui-id attributes (or too few), or when the designer sent a new version that lost them, to attach stable kebab-case ui-ids with aidlc angular-ui-ids (which only adds attributes), re-attach recorded ids to a replaced HTML, name the new elements for a person to approve, and record the locator map.
---

# device-gui-design-ui-ids: デザイン HTML に data-ui-id を付ける・付け直す

## いつ使うか

- 工程 P2。デザイナーの静的 HTML（`docs/device-gui/design/<screen>.html`）に `data-ui-id` が無い・足りないとき（**付いていないのがふつう**）。
- デザイナーが HTML を差し替えたとき（新しい版は ID を失っている）。記録（`<screen>.ui-ids.yaml`）から付け直す。
- 既存の ID の点検を頼まれたとき。

属性を足すのは道具 `aidlc angular-ui-ids` です。開始タグに ` data-ui-id="…"` を差し込むだけで、文言・構造・クラス・改行・インデントは変えません。
AI の仕事は、**どの要素に・どの名前を**付けるかを決めて人に見せることです。HTML を手で書き換えません。

## 付ける要素

| 付ける | 例 |
| --- | --- |
| 押す・入力する要素（道具が見つける。無いとエラー） | ボタン、トグル、入力欄、選択肢、リンク、`role="button"` などの要素 |
| 値を表示する要素 | 装置状態のバッジ、温度、カウンタ、扉の表示、時刻 |
| 条件で出る要素 | 確認ダイアログとその「実行」「キャンセル」、通信途絶のバナー、エラー文言、空の一覧の表示 |
| 一覧 | 一覧の入れ物（`alarm-list`）と代表の 1 行（`alarm-row`） |
| 画面の外枠 | 画面全体（`<screen>-page`。対応表の `static:` に入れる） |

付けない: 純粋な装飾（区切り線・アイコンだけの飾り）、一覧の 2 行目以降のサンプル行（道具は、一覧の行（`li`・`tr`・`option`、`ul`・`ol`・`table`・`role="list"` などの子）のうち、ID の付いた代表の行と同じタグ・クラスの後の行を「繰り返しの見本」として扱う。見た目の同じボタンが並んでいても、それは見本ではないので 1 つずつ名前を付ける）、レイアウトだけの `div`。
画面の一部でない押せる要素（別画面へのリンク、デザインの説明用のボタン）は、ID の代わりに `data-ui-ignore="<理由>"` を付ける（人が承認する）。

## 名前の規則

- 形は `^[a-z][a-z0-9-]*$`。**全画面を通じて一意**（別の画面と同じ名前にしない。必要なら画面名を前に付ける）。
- `<対象>-<種類>`: `start-button`・`setpoint-input`・`setpoint-error`・`device-state-badge`・`chamber-temp`・`door-indicator`・`stale-banner`・`alarm-list`・`alarm-row`・`alarm-empty`。
- 確認ダイアログは `<操作>-confirm`、ボタンは `<操作>-confirm-ok`・`<操作>-confirm-cancel`。
- 表示名（日本語の文言）や位置（`left-button`）で名付けない。文言が変わっても ID は変わらない。
- 既にある ID は変えない（対応表・ケース・コードが参照している）。変えるべきと思ったら理由を添えて質問する。

## 手順 A: 初めて付ける

1. 今の状態を見る。押せるのに ID が無い要素が、番号付きでエラーとして出る。
   ```bash
   aidlc angular-ui-ids docs/device-gui/design/<screen>.html
   aidlc angular-ui-ids docs/device-gui/design/<screen>.html --list      # 全要素に番号（表示要素を選ぶため）
   ```
2. 上の表に当たる要素を選び、名前を決める。要件（I-01）と装置モデル（I-04）のコマンドから、**画面にあるべきなのに HTML に無い要素**（非常停止ボタン、通信途絶のバナー、確認ダイアログ）も挙げる。
3. 人に出す（下の「出力」）。承認されたら、番号で付ける。
   ```bash
   aidlc angular-ui-ids docs/device-gui/design/<screen>.html \
     --assign 12=device-state-badge --assign 38=start-button ... [--ignore 14=画面の外へのリンク] --write \
     --record docs/device-gui/design/<screen>.ui-ids.yaml
   ```
   番号は `--list` を取った時の HTML に対するもの。間に HTML が変わったら取り直す。
4. 終了コード 0（押せる要素がすべて ID か `data-ui-ignore` を持ち、重複が無い）を確かめ、HTML と `<screen>.ui-ids.yaml` を一緒にコミットするよう頼む。

## 手順 B: デザイナーが HTML を差し替えたとき

1. 新しい HTML を同じ場所に置いてもらう（古い版は git に残る）。記録から付け直す案を見る（書き込まない）。
   ```bash
   aidlc angular-ui-ids docs/device-gui/design/<screen>.html --apply docs/device-gui/design/<screen>.ui-ids.yaml
   ```
   道具は、記録した手がかり（タグ・文言・クラス・`id`/`name`/`aria-label` などの属性・親の文言・同じ形の中での順番）の一致度で要素を選ぶ。
   - `+ #n data-ui-id="…" (score …)`: 付ける。点数が低いもの（目安 6 未満）は、要素の説明を読んで正しいか確かめる。
   - **has other text**: いちばん合う要素の文言が変わっている（文言を変えた同じ要素か、よく似た新しい要素か、道具には分からない）。付けない。
     前後の版を見比べて人に確かめ、同じ要素なら `--assign <n>=<ui-id>` で付ける。
   - **ambiguous**: 同じくらい合う要素が 2 つ以上（パネルを複製した、など）。付けない。候補の番号から正しい方を選ぶ。
   - **no element matches**: 見つからない。デザイナーが消したのか、大きく変えたのかを人に聞く。
   - **already carries**: 別の ID が付いている要素と重なった。人に聞く。
   - 最後に残る「ID が無い押せる要素」は、新しく足された要素か、上で付けなかった要素。手順 A の 2〜3 で名前を決める。
   - 未解決（上の 4 種類）が残っている間、`--record` はエラーになり記録を書き換えない（解決していない ID が記録から消えないように）。
2. 人に出す（下の「出力」）。承認されたら書き込み、記録を新しい版で取り直す。
   ```bash
   aidlc angular-ui-ids docs/device-gui/design/<screen>.html --apply docs/device-gui/design/<screen>.ui-ids.yaml \
     [--assign <n>=<ui-id>]... [--ignore <n>=<理由>]... --write --record docs/device-gui/design/<screen>.ui-ids.yaml
   ```
3. 消えた ID・足した ID があれば、対応表（I-10）にも影響する。`aidlc angular-bindings-check docs/device-gui/bindings/<screen>.ui-bindings.yaml` を実行し、
   食い違い（表にあるのに HTML に無い ID、HTML にあるのに表に無い ID）を一覧にして、対応表の持ち主に質問する（表を勝手に直さない）。

## 出力

```markdown
## data-ui-id <screen>.html <日付>

| # | ui-id | 要素（道具の説明） | 種類の見込み | 関係するコマンド / 表示の元 | 根拠 |
| --- | --- | --- | --- | --- | --- |
| 38 | start-button | <button class="btn btn--primary"> "運転開始" | button | startRun | 付け直し（score 11.5） |
| 12 | （ignore: 画面の外へのリンク） | <a class="help-link" href="help.html"> "ヘルプ" | - | - | 新しい要素 |

- 付け直し: 23 / 24（見つからない: dashboard-page → 質問 1）
- 新しい要素: 1（#12。名前の案か ignore の案）
- 質問: 1. … 2. HTML に無いが要る要素: …
```

## 守ること

- HTML を手で書き換えない。属性は `aidlc angular-ui-ids` の `--assign`・`--ignore`・`--apply` で足す（文言・構造・CSS はデザイナーのもの）。
- 一覧の 2 行目以降に ID を付けない（重複は検査のエラー）。
- 画面に無い要素を勝手に HTML へ足さない。質問にする（デザイナーが足す）。
- 曖昧な付け直しを推測で決めない。候補を見せて人に選んでもらう。
- `<screen>.ui-ids.yaml` は道具が書く。手で直さない（直したいときは HTML を直して `--record` を取り直す）。
