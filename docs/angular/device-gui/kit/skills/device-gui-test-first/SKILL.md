---
name: device-gui-test-first
description: Use when drafting test-first acceptance cases (perspectives, conditions, items) for a device-control GUI from the requirements and the device model, in the Markdown form aidlc angular-cases reads, with at least one item per SAF-* safety rule and the negative cases (cannot press, is not sent), for the test owner to correct and freeze before implementation.
---

# device-gui-test-first: 受け入れケースの下書きを作る（確定は人）

## いつ使うか

- 工程 P2。要件（I-01）と装置モデル（I-04）が揃い、実装に入る前。
- **これは下書き**です。テスト担当が直して確定した後は、AI はこのファイルを変えません（変換時の SHA-256 で検知されます）。

## 入力

- 要件 `docs/device-gui/requirements/*.md`（`FR-*`・`NFR-*`・`AC-*`）
- 装置モデル `docs/device-gui/device/device-model.yaml`（状態・コマンド・`SAF-*`・エラー表・時間）
- デザイン `docs/device-gui/design/*.html`（`data-ui-id` と文言）
- OpenAPI（パスとベースパス、応答の形）

## 観点の立て方（この順で漏れを防ぐ）

1. 要件の受け入れ基準（`AC-*`）ごとに 1 観点。
2. 安全制約（`SAF-*`）ごとに、05 のパターン集の「テスト観点のひな形」に従う観点（許される状態・インターロック・確認・非常停止・鮮度・二重送信・範囲・エラー表）。非常停止には「送った直後に別の画面へ移り、その後に失敗・遅延しても文言が見える」ケースを入れる。
3. 装置状態 × コマンドの表を作り、**許されない組み合わせ**から代表を選んで否定のケースにする。
4. エラー表の各種類（ステータスと `code`）ごとに文言のケース。

## 書式（`aidlc angular-cases` が読む Markdown）

```markdown
## 観点: 運転開始のインターロックと確認
要求ID: FR-DASH-03
優先度: 高

### 条件
- C-01: 待機中で扉が閉じている
- C-02: 待機中で扉が開いている

### ST-DASH-010 扉が開いていると運転開始を押せない
- 要求ID: SAF-001
- 条件: C-02
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","doorClosed":false, ...}
- 手順:
  1. /dashboard を開く
- 期待結果:
  - @start-button が無効
  - POST /api/v1/device/run/start は送信されない
```

| 規則 | 内容 |
| --- | --- |
| テスト ID | `ST-<領域>-<番号>`。全ファイルで一意。番号は飛ばしてよい（後から足せるように 10 刻みなど） |
| 安全制約の ID | **確かめる項目の** `- 要求ID:` に書く（観点にまとめて書かない） |
| 装置状態 | 状態取得のモック応答で作る。`API応答` は呼ばれる順に `METHOD /実パス -> ステータス {JSON}` |
| 要素 | `@<ui-id>` だけで指す（デザインの `data-ui-id`） |
| 期待結果 | `@<ui-id> に「文言」`・`@<ui-id> が無効 / 有効 / 表示されない`。文言は一字一句（デザイン・エラー表から） |
| 期待 API | `METHOD /実パス {本文の一部}`。送らないことは期待結果に `METHOD /実パス は送信されない` |
| 期待 CSS | `@<ui-id> { property: 計算後の値 }`（例 `rgb(22, 163, 74)`。デザインの `(test)` の値） |
| 時間 | 「3 秒以上待つ」のように書く（E2E は時計を進めて実装する） |

## 手順

1. 上の順で観点・条件・項目を書く。手順が決まらない項目は手順を空にしてよい（Build and Test が UI Bindings から起こす）が、期待結果は必ず書く。
2. 変換と追跡の検査を実行する。
   ```bash
   aidlc angular-cases docs/device-gui/tests/acceptance-cases.md --out .aidlc-tmp/cases
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --cases .aidlc-tmp/cases/angular-acceptance-cases.json
   ```
3. 変換の警告（使われない条件・項目の無い観点・手順の無い項目）と、`SAF-*` の取りこぼし（Level 4 のエラー）を 0 にしてから人に出す。
4. 対応表（I-10）があれば、対応表から作るテストの観点のうち、どれをケースが覆うかを表にして添える（**none** の安全の観点は、
   単体テスト・E2E が P6・P7 で覆う。テスト担当が受け入れケースでも確かめたいものを選べるように）。
   ```bash
   aidlc angular-binding-tests docs/device-gui/bindings/*.ui-bindings.yaml --model docs/device-gui/device/device-model.yaml \
     --cases .aidlc-tmp/cases/angular-acceptance-cases.json --out .aidlc-tmp/cases
   ```

## 守ること

- 期待値を、実装しやすいように弱めない。要件と装置モデルが言うことを、そのまま確かめる形にする。
- 要件・装置モデルに無い振る舞いのケースを作らない（必要と思ったら質問）。
- 人が確定した後はファイルを変えない。
