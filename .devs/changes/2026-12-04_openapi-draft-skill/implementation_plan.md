# 実装計画: 人が渡すデータから OpenAPI のたたき台を作る skill を、装置制御 GUI のキットに足す

## 目的

装置制御 GUI の手順書（`docs/angular/device-gui/`）では、REST API 仕様（I-03 の OpenAPI）を人が用意する前提にしている。
実際には、装置のコマンド一覧・画面のアクション・既存の Angular サービス・表・メモ・実機の応答しか無いことが多い。
そこで、ユーザーが指定したデータから **OpenAPI のたたき台**を作る skill を足す。確定していない箇所には、人がレビューできる印を残す。
たたき台は、人が確定するまで入力（I-03）として扱わない。

## 方針

1. **skill `device-gui-openapi-draft`**（`docs/angular/device-gui/kit/skills/`）
   - 入力: ユーザーが指定するデータ。置き場所は `docs/device-gui/api/sources/`（任意の形）か、チャットでの指定。
   - 出力: `docs/device-gui/api/<device>-api.openapi.yaml`（OpenAPI 3.0）。
   - 根拠と未確定の印は、OpenAPI の拡張キーで文書の中に置く（別ファイルに分けない。根拠の正本を 1 つにするため）。
     - `x-draft-source`: その操作・項目の根拠（ファイルと位置）
     - `x-review`: 人が決めること（質問、候補、安全に関わるか）。人が決めたら印を消す
   - 推測で埋めない。値が無ければ `x-review` に書き、文書の形は保つ。
2. **検査コマンド `aidlc angular-openapi-check`**（`plugins/angular/tools/angular-openapi-lib.ts`・`angular-openapi-check.ts`）
   - OpenAPI 単体（装置モデルの前でも動く）: パースできる、`openapi` 3.x、`paths`、`operationId` があり一意、
     装置を変える操作に 4xx の応答、エラー本文の `code`、数値の入力に範囲、`servers`。
   - `x-review` の残りを数え、`--review <out.md>` で人が答える質問の一覧を書く。1 件でも残っていればエラー（入力の準備完了 DoR を通さない）。
   - `angular-device-check` も、`apiSpecs` に `x-review` が残っていれば Level 2 でエラーにする（判定は同じ関数を使う）。
3. **手順書・キットをつなぐ**: 02（I-03 の持ち主と書き方）・03（P2 の手順）・06（skills の一覧）・07（チェックリスト・困ったとき）・
   依頼文 P2・雛形 `templates/api/`（README と `sources/README.md`）・`install.sh`（雛形の木を丸ごと置くので変更不要。置かれることを確かめる）。
   プラグインの README・`04-commands-and-checks.ja.md`・`plugin.json`（コマンド追加、版 0.7.0）。
4. **実例**: `example/docs/device-gui/api/sources/` に元データ（コマンド表・メモ）を置き、実例の OpenAPI がそこから作れることを示す。
   テストで、印の付いた OpenAPI が検査で止まり、印を消すと通ることを確かめる。

## 変更しないもの

`core/`・`harness/`。既存の検査の振る舞い（`x-review` の無い文書は従来どおり）。

## 確かめ方

`bun test plugins/angular/tests/plugin.test.ts`、`bun run check`、`install.sh` の dry-run、別コンテキストの反証レビュー。
