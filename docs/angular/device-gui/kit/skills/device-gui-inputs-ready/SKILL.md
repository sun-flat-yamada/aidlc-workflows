---
name: device-gui-inputs-ready
description: Use before AI-DLC requirements work on a device-control GUI (Gate 0 / Definition of Ready), or when asked whether the inputs are ready, to check the human-written inputs under docs/device-gui (requirements, design HTML, OpenAPI, device model, panel constraints, acceptance cases, screen-to-API binding file, project rules), run the deterministic checks, and list exactly what is missing without filling any gap itself.
---

# device-gui-inputs-ready: 入力が AI に渡せる状態か（DoR）を点検する

## いつ使うか

- 工程 P2 の最後（`requirements-analysis` に入る前）。
- 人が「入力は揃った？」「何が足りない？」と聞いたとき。
- 入力のどれかが変わった後（P9 からの戻りを含む）。

## 点検の対象

`docs/device-gui/README.md` の一覧に従う（無ければ次の既定の場所）。

| ID | 既定の場所 |
| --- | --- |
| I-01 要件 | `docs/device-gui/requirements/*.md` |
| I-02 デザイン | `docs/device-gui/design/*.html`・`*.css` |
| I-03 OpenAPI | `docs/device-gui/api/*.openapi.yaml`（`.yml`・`.json`） |
| I-04 装置モデル | `docs/device-gui/device/device-model.yaml` |
| I-05 画面・操作環境の制約 | `docs/device-gui/device/panel-constraints.md` |
| I-06 受け入れケース | `docs/device-gui/tests/*` |
| I-07 実機の応答サンプル（任意） | `docs/device-gui/api/examples/*.json` |
| I-08 プロジェクト規約 | `aidlc/spaces/<space>/memory/project.md` |
| I-10 画面と API の対応表 | `docs/device-gui/bindings/*.ui-bindings.yaml`（ID の記録 `docs/device-gui/design/*.ui-ids.yaml`） |

## 手順

1. 各ファイルがあるか、雛形のまま（`<...>` や `TODO` が残っている）でないかを確かめる。
2. 機械の検査を実行し、出力をそのまま記録する。
   ```bash
   aidlc angular-openapi-check docs/device-gui/api/<device>-api.openapi.yaml --json      # --review は付けない（人が答えている openapi-review.md を書き直さないため）
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --json
   aidlc angular-cases docs/device-gui/tests/<ケースのファイル>... --out .aidlc-tmp/cases
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --cases .aidlc-tmp/cases/angular-acceptance-cases.json
   aidlc angular-ui-ids docs/device-gui/design/<screen>.html --json                       # 画面ごと。押せる要素に ID があるか
   aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage --json   # --review は付けない（人が答えている bindings-review.md を書き直さないため）
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings docs/device-gui/bindings/<screen>.ui-bindings.yaml --cases .aidlc-tmp/cases/angular-acceptance-cases.json
   ```
   CI の雛形があれば、同じものを `DEVICE_GUI_SPECS= bash docs/device-gui/ci/device-gui-checks.sh` で一度に走らせてもよい（スペックはまだ無いので空にする）。
   （`aidlc` が無い手動コピー版は `bun <harness-dir>/tools/aidlc.ts <command>`。`.aidlc-tmp/` は点検の後に消す）
3. 機械で分からない点を読んで確かめる。
   - I-01: 要件に `FR-*`・`NFR-*`・`AC-*` の ID がある。安全制約の本文を書かず `SAF-*` を参照している。未確定事項に決める人と期限がある。
   - I-02: 操作する要素・表示する要素・ダイアログ・バナー・エラー文言に `data-ui-id` がある。ID が kebab-case で重複が無い。繰り返し要素は代表の 1 行だけ。文言が本番のもの（「ダミー」「TBD」「Lorem」が無い）。
   - I-03: `x-review` が残っていない（残っていればたたき台で、入力ではない。skill `device-gui-openapi-draft` の流れに戻す）。全操作に `operationId`。書き込み系の操作のエラー（400・409・503 など）と、エラー本文の `code` の値が書かれている。設定値の範囲が schema にある。
   - I-04: 全コマンドに `allowedIn`。非常停止がある（無いならコメントで理由）。`safety` の各制約の文が 1 文で、検証できる形。
   - I-05: 画面の寸法・入力手段・ブラウザ・通信・電源断の扱いがある。
   - I-06: 全 `SAF-*` を項目の要求 ID で確かめている。「押せない」「送信されない」の否定のケースがある。
   - I-08: Angular・Node の版、コマンド、流用する共通部品、Reuse / Append-only、禁止事項、判断 D-01〜D-05 がある。
   - I-10: `x-review` が残っていない（残っていればたたき台。skill `device-gui-bindings-draft` の流れに戻す）。デザインの ID がすべて表にあり、
     OpenAPI の操作がすべてどこかの要素から呼ばれるか `unbound:` に理由がある。安全の責任者が確認ダイアログと状態条件を確かめた記録がある。
     デザインに `<screen>.ui-ids.yaml` の記録がある（差し替えのときに付け直すため）。
4. 結果を次の形で人に出す。**足りないものを自分で埋めない。**

```markdown
## 入力の準備完了（DoR）点検 <日付>

| ID | 状態 | 足りないもの・質問 | 決める人（分かれば） |
| --- | --- | --- | --- |
| I-01 | OK | - | - |
| I-04 | 不足 | SAF-004 を確かめるケースが無い（angular-device-check Level 4 のエラー） | テスト担当 |

### 機械の検査の結果
（コマンドとその出力の要約。エラーと警告の件数）

### 判断が要る食い違い
- （例）OpenAPI の startRun は 409 を返すが、装置モデルのエラー表に 409 の code が無い
```

## 守ること

- 入力のファイルを書き換えない。案が要るなら、差分の案として別に出し、人の承認を待つ。
- 安全に関わる不足（`safety`・`allowedIn`・非常停止・エラー表）は、推測で「たぶんこう」と書かず、必ず質問にする。
- 検査のエラーを、検査の側を変えて消さない。

## 終わりの条件

- 全 ID の状態が表にあり、機械の検査の結果が添えられている。
- 「不足」が 0 なら、`docs/device-gui/README.md` の DoR のチェックリストへの記入を人に促す（記入するのは人）。
