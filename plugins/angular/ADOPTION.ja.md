# ai-dlc-sdk-angular からの取り込み一覧

`sun-flat-yamada/ai-dlc-sdk-angular`（Angular 22 のフロントパネル GUI 向けに、Copilot CLI で
「実装 → ゲート → 修正」を最大 N 回回し、人が書いた Excel 試験仕様を最終ゲートにする SDK）のうち、
AI-DLC に取り込んだもの・取り込まなかったものとその理由。

**方針**: `core/` と `harness/` には手を入れず、すべて `plugins/angular/` に足した。
プラグインは「足すだけで上書きしない」仕組みなので、`fork/custom-for-angular` は upstream の取り込みで衝突しない。
AI-DLC にはすでにエンジン（どの段に進むか・承認の記録）と conductor（作業の割り振り）があるため、
SDK のうち**それと役割が重なる実行基盤は取らず、Angular 固有の知見と検査だけを取った**。

## 取り込んだもの

| SDK の要素 | 取り込み先 | 補足 |
|---|---|---|
| Angular の実装規約（standalone・`OnPush`・`inject()`・signals・`input()`/`output()`・`@if`/`@for`・zoneless 追従） | `memory/rules.md`・`knowledge/aidlc-developer-agent/angular-implementation-guide.md` | 「プロジェクトの Angular バージョンに従い、機能変更の中で上げない」を足した。v0.5.0 で版ごとに切り替えた（17.3 未満は NgModule・コンストラクタ注入・`@Input()`・`*ngIf` 等。判定は `aidlc angular-env`） |
| REST は既存の API クライアント経由・型付きエラー、`operationId` ごとに 1 メソッド | 同上 | SDK 固有のクラス名（`ApiClient` 等）は「プロジェクトの API クライアントラッパー」に一般化 |
| `data-ui-id` を唯一のセレクタにする規約 | 規約・ガイド・build-and-test の寄与 | |
| `ui-bindings.yaml`（UI 要素 ⇄ API 操作 ⇄ 状態 ⇄ エラー処理の結合） | functional-design の寄与（`frontend-components.md` の `## UI Bindings` 節） | 独立ファイルではなく既存の成果物の節にした（後述） |
| 結合表の Gate 0（`validate-inputs.ts`。表の形・OpenAPI・デザイン HTML・要件との突き合わせ、結合マトリクス） | センサー `angular-ui-bindings`（functional-design・code-generation のゲート）・コマンド `aidlc angular-bindings-check` | `yaml`/`zod` を `Bun.YAML` と手書きの検証に置き換えた。相手が見つかった段だけ走らせ、見つからない段は「未確認」と出す。code-generation ではテンプレートの `data-ui-id` との照合を足した（SDK には無い） |
| Excel パーサー（`excel-to-test-ast.ts`・subsystem-cases） | コマンド `aidlc angular-cases`（xlsx/CSV/Markdown → `angular-acceptance-cases.json`）・`angular-acceptance-gate` の強化 | `exceljs` を使わず ZIP と XML を自前で読む（`node:zlib`）。SDK の見出しの別名・ハッシュの形は互換で、SDK のサンプル Excel から同じ `casesSha256` が出ることを確かめた |
| 入力が食い違ったときの優先順位（振る舞い＝bindings、見た目＝デザイン、通信形式＝OpenAPI） | 規約・functional-design の寄与・ガイド | |
| 変更影響マップと境界ゾーン（immutable / extensible=追記のみ / rebuildable / deletable） | code-generation の寄与（計画の `## Change Impact Map`） | ゾーンは計画の中で宣言する形にした（後述） |
| build → lint → unit(+coverage) を緑になるまで回す、閾値 80/70/80/80 | `memory/phases/construction.md`・code-generation の寄与 | |
| 人が書いた受け入れ試験仕様を最終ゲートにする（1 ケース 1 テスト、`[<case id>]` タイトル、期待値は変えない、skip 不可、ケースファイルのハッシュ不変） | build-and-test の寄与・センサー `angular-acceptance-gate`・`knowledge/aidlc-quality-agent/` | Excel 列の記法（`@ui-id`、モック応答、期待 API リクエスト）はガイドに記載 |
| テストの骨抜き禁止（`.skip`/`.only`/`xit`/`fit`/`test.fixme`/`waitForTimeout`/`force: true`） | 規約・センサー `angular-test-integrity` | SDK では skill の文章だけだった部分を、決定的な検査にした |
| 失敗の分類（B 境界 / D デザイン未反映 / A API 契約の誤読 / R 再利用の破れ / T テスト欠陥 / E 環境）と最小修正、同じ修正の再試行禁止 | build-and-test の寄与・品質ガイド | |
| （SDK には無いが追加）Angular CLI の MCP サーバー（`ng mcp`） | コマンド `aidlc angular-mcp`・reverse-engineering と code-generation の寄与・developer の knowledge・doctor | 後述「Angular CLI MCP サーバー」 |
| 反復の上限（最大 N 回） | build-and-test の寄与（同じケースが 3 回直らなければ人に戻す） | ループを回す道具ではなく「止めて人に渡す」規律として取り込んだ |
| （SDK には無いが追加。v0.6.0）装置制御 GUI の装置モデル（状態・コマンド・安全制約 `SAF-*`・エラー表・`timing`） | コマンド `aidlc angular-device-check`・functional-design の寄与・手順書 `docs/angular/device-gui/` | 装置の状態と安全制約を、OpenAPI・UI Bindings・受け入れケースまで機械でたどれるようにした。skills・依頼文・雛形はプラグインではなく手順書のキット（対象リポジトリへ `install.sh` で置く）にした |
| （v0.8.0・Issue #18）受け入れの証跡を実行そのものから取る（Playwright の JSON レポート、各期待の注記 `aidlc-verified`）、失敗しようのない確かめ（握りつぶす `try-catch`・`.catch(`・`if (false)`・早い `return`・確かめの無いテスト）の検出、行内の `allow` 印で指摘を消さない | センサー `angular-acceptance-gate`・`angular-test-integrity`・build-and-test の寄与・キットの skill `device-gui-e2e` | SDK の AST 検査は TypeScript の構文木を使うが、プラグインは依存を持てないので、コメントと文字列を消した上での字句走査にした。ブラウザでのミューテーション検査は取り込まなかった（後述） |
| （v0.8.0・Issue #19・#21）装置モデル検査の抜け穴（複数 `apiSpecs` の重複 `operationId`、`press` 以外の確認の答え・API を呼ぶ「キャンセル」、`servers` のベースパス、ケースの本文と状態コード）と、P1 の Angular の死角の検算（`aidlc angular-as-is-scan`） | `angular-device-check`・コマンド `aidlc angular-as-is-scan`・手順書 01 §4・03 P1・skill `device-gui-as-is` | 2 経路の検算（ep-diff / bnd-diff 相当）を、別リポジトリを起こさない標準の P1 でも使える読み取り専用のコマンドにした |
| （SDK には無いが追加。v0.7.0）元データから OpenAPI のたたき台を作る（根拠 `x-draft-source`・人が決めること `x-review`） | コマンド `aidlc angular-openapi-check`・手順書のキットの skill `device-gui-openapi-draft` | たたき台が確定扱いされないよう、`x-review` が残っている間は OpenAPI の検査と装置モデルの検査をエラーにした |
| （SDK には無いが追加。v0.8.0）画面と API の対応表を単独のファイル（I-10）を正本にし、AI のたたき台（`x-review`）を人が確定する。デザイン HTML への `data-ui-id` の付与と、差し替え後の付け直し。双方向の網羅検査。対応表からのテスト観点 | コマンド `aidlc angular-ui-ids`・`aidlc angular-binding-tests`、`angular-bindings-check` の `--coverage`・`--review`・`bindingsFile:`、手順書のキットの skill `device-gui-design-ui-ids`・`device-gui-bindings-draft`、CI の雛形 | 表を 2 か所に書かないよう、`frontend-components.md` は `bindingsFile:` で指すだけにした。HTML は道具が開始タグに属性を差し込むだけで、AI は手で書き換えない。付け直しは手がかりの一致度で選び、曖昧なものは人に選ばせる。押せるのに ID も `data-ui-ignore` も無い要素、`on` の無いボタン、どの画面も呼ばず `unbound:` にも無い操作、許可されない状態で押せるコマンドはエラーにした（装置モデルの検査で、どの画面も呼ばないコマンドは警告からエラーへ） |

## 取り込まなかったもの

| SDK の要素 | 理由 |
|---|---|
| Copilot CLI アダプター（`copilot -p` の起動・プロンプトファイル・使用量の取得） | AI-DLC は 7 つのハーネス（Claude Code・Kiro・Codex・Cursor・opencode・Copilot など）で同じ中核を動かす設計で、特定 CLI の起動は各ハーネスが持つ。Copilot 向けにはすでに `harness/copilot/` がある |
| ブラウザでのミューテーション検査（DOM の文言・入力値・`disabled` などを変造して再実行し、生き残るテストを不合格にする） | 受け入れテストを実行して変造する仕組みはセンサー（ゲートで記録を読むだけ）の範囲を超え、テストランナーとブラウザを道具側が持つことになる。代わりに、期待ごとの実行時の注記（`aidlc-verified`）で「確かめずに通ったテスト」を見つけ、値を見ない弱い確かめ（`toBeVisible` だけ等）は skill `device-gui-e2e` の書き方と反証レビューで防ぐ（Issue #18） |
| 独自オーケストレーター（準備 → 反復 i=1..N → 後処理を自動で回す `full-loop`） | AI-DLC ではエンジンが次の段を決め、conductor が作業を割り振り、人がゲートで判断する。自動で N 回回す別ループを足すと「進め方の持ち主」が二重になり（AGENTS.md の One owner per rule に反する）、人が舵を握る原則とも衝突する。上限と失敗の扱いだけを規律として取った |
| git diff による境界ガードの自動リバート（違反ファイルを丸ごとベースラインに戻す） | 一度書いた作業をツールが黙って消す破壊的な動作で、AI-DLC の「ガードは次の一手を示して止めるだけ、人の作業や設定を勝手に変えない」に反する。追記可能なファイルでは正しい追記まで消える欠点も SDK 自身が書いている。代わりに計画の影響マップで宣言し、失敗分類 B で直させる |
| `boundary-policy.yaml` という独立の設定ファイル | プロジェクトごとにパスが違い、AI-DLC には既にプロジェクト規約（`memory/project.md`）と計画承認がある。ゾーンは Code Generation の計画に書き、人が承認する形にした。v0.8.0 で、その `project.md` と計画の表を読む読み取り専用の照合（`aidlc angular-boundary-check`）を足した（Issue #20） |
| `ui-bindings.yaml` の JSON Schema（`write-schemas.ts`）と `exceljs` 依存 | 表は Markdown の中にあり、エディタ補完の対象ではない。AI-DLC の配布物は実行時に Bun 標準以外の依存を持たないので、Excel は依存なしで読む形で取り込んだ（上の表） |
| `ui-bindings.yaml` を独立した成果物にすること | プラグインが per-Unit の段に足す成果物は、その段の全 Unit 種別（service・library を含む）で必須になる。UI のある Unit だけが作る既存の `frontend-components.md` の節にすれば、UI のない Unit を邪魔しない |
| QCD ベンチマーク（人の開発との品質・コスト・納期比較、`human-qcd.json`） | 同じ要件を人でも開発した実験用の比較で、通常の開発では基準データが無い。AI 使用量の記録は AI-DLC 側に別の仕組み（usage ledger）がある |
| 逆生成ドキュメント skill（再利用/差分アーキテクチャ・画面と状態・API シーケンス・要件⇄テストの 4 軸） | AI-DLC は設計を先に作ってから実装する順序で、同じ内容（コンポーネント、状態遷移、契約、トレーサビリティ）が functional-design・contract-design・traceability.json に既にある。既存コードからの逆生成は reverse-engineering 段が担う |
| インストーラー（`install.ts`。別の Angular リポジトリへコピー） | AI-DLC にはハーネスごとのプラグイン配布（マーケットプレイス・フォルダ投入と compose）がある |
| サンプルアプリ（800×480 のフロントパネル、ブザー音 `beep`、`PanelStatusService` などの組み込み機器固有の制約） | 特定製品の前提で、Angular 一般には当てはまらない。チームが必要なら自分の `memory/team.md` や `knowledge/` に書く |
| リポジトリ衛生（secret scan スクリプト、Dependabot、Prettier/EditorConfig、Issue/PR テンプレート、Copilot 用 `copilot-instructions.md`、`.github/skills/` の配置） | AI-DLC には upstream の CI・セキュリティスキャン・テンプレートが既にある。skill の中身は上の各取り込み先に移した |

## Angular CLI MCP サーバー<a id="angular-cli-mcp-server"></a>

Angular CLI 20.2 以降に内蔵の MCP サーバー（`ng mcp`）を、効果のあるツールに絞って使う。

| ツール | 判断 | 理由 |
|---|---|---|
| `list_projects` | 使う（reverse-engineering・code-generation） | `angular.json` からアプリ/ライブラリ・ソースルート・Angular のバージョンを決定的に返す。推測が要らない |
| `get_best_practices` | 使う（code-generation） | インストール済みの Angular バージョンに合ったベストプラクティスを返す。プラグインの静的なガイドは版が進むと古くなる |
| `onpush_zoneless_migration` | 使う（reverse-engineering） | OnPush/zoneless 化が済んでいない箇所の分析。既存コードの変更検知の負債を事実として記録できる |
| `search_documentation` | 使わない（`--local-only` で外す） | angular.dev へ問い合わせる。ローカル実行の指示に合わせてネットに出ない構成にした |
| `run_target`・`devserver_start`/`stop` | 使わない（`--read-only` で外す） | ビルド・テスト・開発サーバーは各段が自分のコマンドで実行し、その出力を証跡にしている。経路が二重になる |
| `devserver_wait_for_build`・`ai_tutor` | 有効だが流れでは使わない | 開発サーバーを起動しない構成では使い道が無い／人向けの学習機能 |

- **ローカル実行**: `npx --no-install ng mcp --read-only --local-only` を stdio で起動する。プロジェクトに入っている CLI を
  その人のマシンで動かし、何もダウンロードせず、ネットにも出ず、プロジェクトのファイルも変えない。
- **配り方**: AI-DLC のプラグインは MCP 設定を配布物に載せられない（core を変えると upstream と衝突する）ため、
  本人が `aidlc angular-mcp` を実行したときだけハーネスのプロジェクト MCP 設定に書く。同名の別設定は上書きせず、`--remove` で戻せる。
  `/aidlc --doctor` は Angular ワークスペースで未設定のとき advisory で知らせる。
- **古い Angular（CLI 20.2 未満）**: `aidlc angular-mcp --bridge` で、版を固定した新しい CLI（既定 22.3.0）を
  ランチャー `angular-mcp-bridge.ts` 経由で起動する。新しい CLI はプロジェクトの古い CLI に処理を渡してしまうので
  `NG_DISABLE_VERSION_CHECK=true` で止め、新しい CLI が要る Node.js を `--node` で指定できる（プロジェクトの Node は変えない）。
  Angular 12 のワークスペースで `list_projects` が正しく読めることを確かめた。`get_best_practices` は 21 未満では
  版ごとのガイドが無く現行 Angular 向けを返すため、ブリッジでは `list_projects` だけを使う。初回起動時に npm から取得するので、
  既定では使わず本人が `--bridge` を選んだときだけにした。使い方は `docs/angular/05-angular-mcp.ja.md`。
