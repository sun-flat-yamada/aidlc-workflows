# 装置制御 GUI のインプット（docs/device-gui）

このフォルダは、AI と開発する装置制御 GUI の**人が用意するインプット**の置き場所です。
書き方は aidlc-workflows（`fork/custom-for-angular`）の手順書 `docs/angular/device-gui/02-inputs.ja.md` にあります。

## 入力の一覧

| ID | インプット | ファイル | 書く人 | 版（コミット / 日付） | 状態 |
| --- | --- | --- | --- | --- | --- |
| I-01 | 要件 | `requirements/REQ-<領域>-<名前>.md` | <要件担当> |  | 未着手 |
| I-02 | デザイン HTML/CSS | `design/<screen>.html`・`.css` | <デザイナー> |  | 未着手 |
| I-03 | OpenAPI | `api/<device>-api.openapi.yaml` | <API 担当> |  | 未着手 |
| I-04 | 装置モデル | `device/device-model.yaml` | <装置担当> / 承認 <安全の責任者> |  | 未着手 |
| I-05 | 画面・操作環境の制約 | `device/panel-constraints.md` | <装置担当> |  | 未着手 |
| I-06 | 受け入れケース | `tests/acceptance-cases.md` | <テスト担当> |  | 未着手 |
| I-07 | 実機の応答サンプル（任意） | `api/examples/*.json` | <装置担当> |  | 未着手 |
| I-08 | プロジェクト規約 | `aidlc/spaces/<space>/memory/project.md`（下書き `project-memory.md`） | <開発リーダー> |  | 未着手 |
| I-09 | 装置のドメイン知識 | `aidlc/spaces/<space>/knowledge/device/` | <装置担当> |  | 未着手 |
| I-10 | 画面と API の対応表 | `bindings/<screen>.ui-bindings.yaml`（たたき台は AI。`design/<screen>.ui-ids.yaml` は ID の手がかり） | <装置担当> / 承認 <安全の責任者> |  | 未着手 |

## 準備完了（Definition of Ready）の記録

| # | 確認すること | 確認者 | 日付 |
| --- | --- | --- | --- |
| 1 | I-01 要件に ID があり、未確定事項に決める人と期限がある。安全制約は `SAF-*` の参照だけ |  |  |
| 2 | I-02 デザインの操作・表示・ダイアログ・バナーに `data-ui-id` があり、重複が無い。文言が本番のもの |  |  |
| 3 | I-03 OpenAPI の全操作に `operationId`、エラーのステータスと `code`、設定値の範囲がある |  |  |
| 4 | I-04 `aidlc angular-device-check docs/device-gui/device/device-model.yaml` がエラー 0。安全の責任者が `safety` を承認した |  |  |
| 5 | I-05 制約が表で書かれている |  |  |
| 6 | I-06 `aidlc angular-cases` で変換でき、警告を判断した。すべての `SAF-*` に項目がある |  |  |
| 7 | I-08 `project.md` に版・コマンド・共通部品・禁止事項・判断 D-01〜D-05 がある |  |  |
| 8 | I-10 `aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage` がエラー 0（`x-review` が残っていない）。安全の責任者が確認ダイアログと状態条件を確かめた |  |  |
| 9 | `bash docs/device-gui/ci/device-gui-checks.sh` がエラー 0（P6 の前は `DEVICE_GUI_SPECS=` で） |  |  |
| 10 | 入力の版を上の表に記録した |  |  |

## 変更の記録

| 日付 | 変えた入力 | 内容 | 戻った工程 |
| --- | --- | --- | --- |
