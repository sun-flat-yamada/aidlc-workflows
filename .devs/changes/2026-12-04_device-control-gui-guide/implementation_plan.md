# 実装計画: Angular 12 の装置制御 GUI を AI と開発する手順書・skills・prompts を整備する

## 目的

Angular 12 の既存コードベースに、デザイン HTML で渡されたダッシュボード画面と、それに対応する REST API の操作を実装する
装置制御用 GUI を、AI と確実に開発するための**体系的な手順書**と、すぐ使える **skills / prompts / インプット雛形 / 実例**を揃える。

既存の資産（`plugins/angular`・`plugins/codebase-atlas`・`docs/angular/01〜04`・codebase-atlas の `angular-typescript` Playbook・
graphify・Angular CLI MCP のブリッジ）はそのまま使い、重複して書かない。足すのは「装置制御」に固有の部分と、それらを 1 本の流れにつなぐ部分。

## 何が足りないか（既存資産との差分）

| 足りないもの | 理由 |
| --- | --- |
| 装置の状態・コマンド・安全制約（インターロック・確認・非常停止・データ鮮度）・エラー表を人が定義する入力 | UI Bindings は「画面の状態」を持つが「装置の状態」と「どのコマンドがどの装置状態で許されるか」を持たない。ここを AI が推測すると危険側に倒れる |
| その入力を機械で検査する仕組み | 散文の安全制約は素通りする。インターロックの効いたコマンドに `enabledWhen` が無い・確認ダイアログが無い・安全制約を検証する受け入れケースが無い、を機械的に見つけたい |
| Angular 12 で装置制御 GUI を作るときの具体（Node の二本立て、Karma、RxJS でのポーリング、MCP ブリッジの制約、ダッシュボードの繰り返し要素の `data-ui-id`） | `docs/angular/` は Angular 版に依らない一般論。装置 GUI 固有の型とその Angular 12 での書き方が無い |
| 工程ごとの人間の作業・レビュー箇所・プロンプトを 1 本にした手順書と、ホストにそのまま入れられる skills | 既存の 01〜04 はプラグインの使い方。リバース → 入力整備 → 要件 → 設計 → テストファースト → 実装 → 受け入れ → 実機確認の通しが無い |

## 方針

1. **新コマンド `aidlc angular-device-check`**（`plugins/angular/tools/angular-device-lib.ts`・`angular-device-check.ts`）。
   人が書く装置モデル `device-model.yaml`（装置状態・コマンド＝`operationId`・安全制約 `SAF-*`・エラー表・時間制約）を、
   レベル別に検査する（相手が無いレベルは `not_checked`。既存の bindings 検査と同じ流儀・依存ゼロ・`Bun.YAML`）。
   - L1 モデル自身: ID 形式、`allowedIn` が装置状態に含まれる、遷移の両端、安全制約の参照、種別、時間の書式
   - L2 契約: コマンドと状態取得が OpenAPI の `operationId` にある、状態のパスが応答にある、エラー表の HTTP コードがどこかの応答にある
   - L3 UI Bindings: 装置状態で制限されるコマンドを呼ぶ要素に `enabledWhen` がある（`device.` を参照する）、確認必須のコマンドに `confirm` がある、
     非常停止に状態制限が付いていない、UI の無いコマンドを明示している
   - L4 受け入れケース（`angular-acceptance-cases.json`）: すべての安全制約 `SAF-*` を検証するケースがある、各コマンドを期待 API で検証するケースがある
   - `--matrix` で安全制約 → コマンド → 画面要素 → ケースの追跡表を出す（人のレビュー用）
2. **`functional-design` の Step 4a に 1 段落足す**: 装置モデルがあれば `angular-device-check` を通す。ゲートのセンサーにはしない（advisory を増やさず、手順と skill で回す）。
3. **手順書** `docs/angular/device-gui/`（日本語）: 全体像・環境・インプットの定義と配置・工程別手順（AI とのやりとり、ゲート、人のレビュー）・Angular 12 の書き方・装置制御のパターン集・skills と prompts の使い方・レビューのチェックリスト。
4. **キット** `docs/angular/device-gui/kit/`: 対象リポジトリへ入れる skills（Agent Skills 形式の `SKILL.md`）、工程別プロンプト、インプット雛形、導入スクリプト `install.sh`。
5. **実例** `docs/angular/device-gui/example/`: 小さな装置ダッシュボード（状態表示・運転開始/停止・設定値・警報一覧・非常停止）の全インプット。
   `angular-bindings-check`・`angular-cases`・`angular-device-check` が通ることをテストで確かめる。

## 変更するファイル（`core/`・`harness/` は触らない）

- `plugins/angular/tools/angular-device-lib.ts`・`angular-device-check.ts`（新規）
- `plugins/angular/.aidlc-plugin/plugin.json`（コマンド追加・版 0.6.0）・`README.md`・`ADOPTION.ja.md`（あれば一言）
- `plugins/angular/contributions/construction/functional-design.md`（Step 4a に装置モデルの検査）
- `plugins/angular/tests/plugin.test.ts`（装置モデル検査の単体・実例の一括検査）
- `docs/angular/device-gui/**`（新規）・`docs/angular/04-commands-and-checks.ja.md`（コマンド一覧に追記）・`README.ja.md`（入口からのリンク）

## 検査

- `bun test plugins/angular/tests/plugin.test.ts`
- `bun scripts/package.ts --check`、`bun run typecheck`、`bun run lint`（`bun run check` の該当部分）
- キットの `install.sh` を一時ディレクトリの Angular 12 風フィクスチャへ流して配置を確かめる
- コミット前に別コンテキストのサブエージェントで反証レビュー

## PR

`plugins/angular` は `fork/custom-for-angular` にだけあるので base は `fork/custom-for-angular`。ready で作る（自動マージ対象外なので人がマージする）。
