# CI の雛形

| ファイル | 中身 |
| --- | --- |
| `device-gui-checks.sh` | 6 つの検査を順に走らせる。どれか 1 つでもエラーなら終了コード 1 |
| `device-gui-checks.yml` | GitHub Actions の例。対象リポジトリの `.github/workflows/` に写し、`ref` をチームで固定したタグ／コミットに合わせる |

走らせる検査（まだ無い入力の段は飛ばす）:

1. `aidlc angular-openapi-check` — OpenAPI。たたき台の `x-review` が残っていればエラー
2. `aidlc angular-ui-ids` — デザイン HTML。押せる要素に `data-ui-id` が無い・重複していればエラー
3. `aidlc angular-bindings-check --coverage` — 画面と API の対応表。どの要素からも呼ばれない操作、`on` の無いボタン、
   `bind` の無い入力、ID の無い押せる要素、`x-review` の残りをエラーに
4. `aidlc angular-cases` — 受け入れケースを JSON に
5. `aidlc angular-device-check` — 装置モデル。状態条件・確認ダイアログの欠けた安全操作、画面から呼ばれないコマンドをエラーに
6. `aidlc angular-binding-tests` — 対応表から作るテストの観点。安全に関わる観点が受け入れケースにもスペックの題名（`BT-…`）にも無ければエラー（スペックの場所 `DEVICE_GUI_SPECS` — 既定 `src e2e acceptance` — があるときだけ。動くテストの題名だけを数え、`xit`・`.skip`・コメントは数えない）

飛ばした段で確かめていないこと（OpenAPI や対応表が無い、スペックが無いので観点の網羅を見ていない、など）は、最後に「未確認」として並びます。
未確認があるときの結果は「エラーなし（上の未確認を除く）」で、終了コードは 0 です。入力がそろったら未確認が消えることを確かめてください。

手元でも同じものを走らせられます（`bash docs/device-gui/ci/device-gui-checks.sh`）。表は `device-gui-reports/` に出ます。
CI など `aidlc` を対話導入しない環境では、`AIDLC_TOOLS_DIR=<plugins/angular/tools のパス>` を渡すと `bun` で各検査スクリプトを直接実行できます。
