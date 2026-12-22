# プロジェクト規約（I-08 の下書き）

> これを `aidlc/spaces/<space>/memory/project.md` に写して埋めます。AI-DLC が全工程で読みます。

## 版と環境

- Angular <12.x.x>、TypeScript <4.x>、RxJS <6.x / 7.x>。**機能開発の中で版を上げない**（上げるのは別の変更で人が決める）。
- アプリ用 Node: <14.x>（切り替え: `<nvm use>`）。道具用 Node: <22.x>（MCP ブリッジ・受け入れ E2E）。
- Node の範囲外でビルドが落ちたら環境の問題。コード・依存関係・`NODE_OPTIONS` で回避しない。

## コマンド（アプリ用 Node で）

| 目的 | コマンド |
| --- | --- |
| ビルド | `<npx ng build>` |
| 単体テスト + カバレッジ | `<npx ng test --watch=false --browsers=ChromeHeadless --code-coverage>` |
| lint | `<npm run lint / 無し>` |
| 受け入れ E2E（道具用 Node） | `<cd acceptance && APP_NODE=... npx playwright test>` |
| シミュレータ | `<node tools/device-sim/server.mjs --scenario default>` と `<npx ng serve --proxy-config proxy.conf.device-sim.json>` |

## Angular 12 の書き方

- NgModule・コンストラクタ注入・`BehaviorSubject` と `async` パイプ・`*ngIf`/`*ngFor`（`trackBy`）・`@Input()`/`@Output()`・`OnPush`。
- standalone・`inject()`・signals・`@if`/`@for`・`input()`/`output()`・`provideHttpClient()` は使わない。
- Angular CLI MCP は `list_projects` だけを使う。`get_best_practices` と angular.dev の Agent Skills は現行版向けなので従わない。

## 流用する共通部品（P1 の流用カタログで確定）

| 部品 | 場所 | 使い方 |
| --- | --- | --- |
| <API クライアントのラッパー> | `<path>` | <get/post とエラーの型> |
| <確認ダイアログ> | `<path>` | <open(message): Observable<boolean>> |

## 境界（判断 D-05）

- Reuse（変更しない）: `<src/app/core/**>`, `<src/app/shared/**>`
- Append-only（追記だけ）: `<src/app/app-routing.module.ts>`, `<src/app/app.module.ts>`, `<menu の定義>`

## 判断

| ID | 決めたこと | 日付・決めた人 |
| --- | --- | --- |
| D-01 既存コード解析の深さ | <標準 / 深い> |  |
| D-02 Unit の切り方 | <1 画面 1 Unit> |  |
| D-03 受け入れ E2E の置き場所 | <A: acceptance/ の Playwright> |  |
| D-04 開発中の装置の相手 | <ケースごとのモック + シミュレータ / 実機の時期> |  |
| D-05 Reuse / Append-only | <上の境界> |  |
| 飛ばす AI-DLC の段 | <Ideation の市場調査・チーム編成、Operation の段 など> |  |

## 装置制御の禁止事項

- 非常停止を無効にしない・確認を挟まない・送信中の待ちに巻き込まない。送った要求を時間切れや画面の破棄で中止しない。失敗・遅延の文言は、画面を移っても見えるようにアプリ共通の場所に出す。
- 装置の状態を画面の中だけで推測して操作を許さない（表示と判定は読んだ値で）。
- コマンドを自動で再送しない。
- `docs/device-gui/` の入力（要件・デザイン・OpenAPI・装置モデル・受け入れケース）を AI が変えない。食い違いは質問する（安全に関わるものは必ず）。
- テストを弱めない（`.skip`・`fit`・固定待ち・`force: true`・期待値の緩め・閾値の引き下げ）。
