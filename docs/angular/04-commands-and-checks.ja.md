# 04. コマンド・センサー・トラブルシューティング

[← ルートガイドへ戻る](../../README.ja.md) | [← 03. 開発フローと確認事項](03-workflow.ja.md)

このページでは、`angular` と `codebase-atlas` の 2 プラグインが提供するコマンド・センサーの仕様と、よくあるエラーの対処法をまとめています。

> **コマンドの呼び出し方の読み替え**
>
> - ターミナル（ネイティブ版）: `aidlc <command> ...`
> - ターミナル（手動コピー版）: `bun <harness-dir>/tools/aidlc.ts <command> ...`
> - チャット内: `/aidlc <command> ...`（Codex CLI は `$aidlc <command> ...`）

---

## 1. プラグインコマンド一覧

### `aidlc angular-env`

対象 Angular プロジェクトの Angular・TypeScript・Node.js の互換範囲、プロジェクトが固定している Node（`.nvmrc`・`.node-version`・`.tool-versions`・`package.json`）、PATH 上の `node` が範囲内か、単体テスト・E2E・lint のランナーと実行コマンド、およびその版で使える Angular API の一覧を表示します。

```bash
aidlc angular-env          # 人間向けの環境サマリーを表示
aidlc angular-env --json   # 同じ内容を JSON で出力
```

- 終了コード: `0` = Angular ワークスペース（`angular.json` または `nx.json`）で解析成功 / `1` = ワークスペース外

### `aidlc angular-mcp`

Angular CLI 内蔵の MCP サーバー（`npx --no-install ng mcp --read-only --local-only`）を、現在のハーネスのプロジェクト MCP 設定へ追加・確認・削除します。

```bash
aidlc angular-mcp            # プロジェクトの MCP 設定に追加（同名の別設定は上書きしない）
aidlc angular-mcp --dry-run  # 変更内容だけ表示し、ファイルは変更しない
aidlc angular-mcp --remove   # このコマンドが追加したエントリを削除する
aidlc angular-mcp --print    # 設定 JSON を標準出力へ表示（自動編集対象外のハーネス用）
aidlc angular-mcp --bridge [--node <node の実行ファイル>] [--cli <x.y.z>]
                             # CLI が 20.2 未満のプロジェクト向け。版を固定した新しい CLI をブリッジとして登録する
```

- 対象ハーネス: `.claude` → `.mcp.json` / `.kiro` → `.kiro/settings/mcp.json` / `.cursor` → `.cursor/mcp.json` / `.codex` → `.codex/config.toml` / `.aidlc` は Copilot CLI と opencode が共有するので、ハーネス名で分ける（`copilot` → `.mcp.json`、`opencode` → `opencode.json`）
- 前提: プロジェクトに `angular.json`（または `nx.json`）と `@angular/cli >= 20.2` が入っていること（20.2 未満は `--bridge`）
- このコマンドが書いた設定（ローカル・ブリッジ）は自分のものとして扱い、方式の切り替え（例: Angular を上げた後に `--bridge` なしで再実行）と `--remove` ができる
- 方式の選び方・Node.js の指定・使い方: [05. Angular CLI MCP サーバーをローカルで使う](05-angular-mcp.ja.md)

### `aidlc angular-bindings-check`

`frontend-components.md` の `## UI Bindings` YAML ブロック（または単体の `*.ui-bindings.yaml`）を検証します。ゲートで動く `angular-ui-bindings` センサーと同じ検査を手動で実行できます。
ブロックが `bindingsFile: <path>` の 1 行だけなら、その単体ファイルを読みます（表を 2 か所に書かないため。書き方は [装置制御 GUI の手順書 02 §10](device-gui/02-inputs.ja.md#ui-bindings-file)）。

```bash
aidlc angular-bindings-check <frontend-components.md|bindings.yaml>... [--coverage] [--review <out.md>] [--matrix <out.md>] [--json]
```

| オプション | 内容 |
| --- | --- |
| `--coverage` | 渡したすべての表を合わせて、OpenAPI の操作のうちどの画面要素も呼ばず `unbound:`（理由つき）にも無いものをエラーにする |
| `--review <out.md>` | 残っている `x-review` を、人が答える表（安全に関わるものが先頭、根拠の `x-draft-source` 付き）で書き出す |
| `--matrix <out.md>` | UI 要素 ⇄ API 操作 ⇄ 状態の結合マトリクスを Markdown で出力 |
| `--json` | 検証結果（`pass`, `findings`, `warnings`, `checked`, `not_checked`）を JSON 出力 |

- エラー（主なもの）: 契約に無い `operationId`、デザインに無い `ui-id`、デザインにあって表に無い `data-ui-id`、**押せるのに `data-ui-id` も `data-ui-ignore` も無い要素**、**`on` の無いボタン**、`static` に入れた押せる要素、**`x-review` が残っている**、`unbound:` の操作が契約に無いか実際に呼ばれている
- 終了コード: `0` = エラーなし / `1` = エラーあり（または `## UI Bindings` ブロックなし） / `2` = 引数エラー

### `aidlc angular-ui-ids`

デザイナーの静的 HTML に `data-ui-id` を付け、差し替えられた HTML に付け直します。開始タグに属性を差し込むだけで、文言・構造・クラス・改行は変えません。
使い方は [装置制御 GUI の手順書のキットの skill `device-gui-design-ui-ids`](device-gui/kit/skills/device-gui-design-ui-ids/SKILL.md) にあります。

```bash
aidlc angular-ui-ids <design.html> [--list] [--apply <map.yaml>] [--assign <n>=<ui-id>]... [--ignore <n>=<reason>]... [--write | --out <file>] [--record <map.yaml>] [--json]
```

| オプション | 内容 |
| --- | --- |
| （なし） | ID の一覧と、押せるのに ID の無い要素（番号付きのエラー）、重複・形の誤りを出す |
| `--list` | 全要素に番号を付けて出す（表示要素を選ぶため） |
| `--assign <n>=<ui-id>` | 番号 `n` の要素に `data-ui-id` を付ける（複数指定可） |
| `--ignore <n>=<reason>` | 画面の一部でない押せる要素に `data-ui-ignore` を付ける |
| `--apply <map.yaml>` | 記録から付け直す。手がかり（タグ・文言・クラス・属性・親・順番）の一致度で選び、曖昧・見つからない・別の ID と重なったものは付けずに報告する |
| `--write` / `--out <file>` | 書き込む（無ければ案を出すだけ） |
| `--record <map.yaml>` | 各 ID の手がかりを記録する（書き込む変更が残っているとエラー） |
| `--json` | 結果を JSON 出力 |

- 終了コード: `0` = 押せる要素がすべて ID か `data-ui-ignore` を持ち、重複も曖昧さも無い / `1` = 問題あり / `2` = 引数エラー

### `aidlc angular-binding-tests`

対応表が約束する振る舞いを、テストの観点 `BT-<ui-id>-<観点>` として書き出し、受け入れケースと spec に突き合わせます。

```bash
aidlc angular-binding-tests <bindings.yaml|frontend-components.md>... [--model <device-model.yaml>] [--cases <angular-acceptance-cases.json>] [--specs <dir|file>]... [--out <dir>] [--json]
```

| オプション | 内容 |
| --- | --- |
| `--model <file>` | 装置モデルから、押せない装置状態ごと（`not-in-<状態>`）・インターロック・エラーの種類ごとの観点を足し、安全制約を添える |
| `--cases <json>` | `angular-cases` が出した JSON と突き合わせ、ケースで確かめる観点に印を付ける |
| `--specs <dir または file>` | 動くテストの題名（`it(`・`test(`・`describe(` の行）に BT の ID がある観点を、確かめたものとして数える（複数指定可）。`xit`・`.skip`・`.todo`・コメントの中の ID は数えない |
| `--out <dir>` | `binding-tests.md` と `binding-tests.json` を書く |
| `--json` | 観点と結果を JSON 出力 |

- 「どの状態でも押せる」（非常停止の `always`）は、1 つのケースでは確かめきれないので、ケースでは数えず spec だけで数える
- 観点: `sends`・`confirm-cancel`・`not-in-<状態>`・`needs-<項目>`・`stale`・`sending`・`error-<種類>`・`shows`・`visible`・`invalid`・`always`（非常停止）
- `--specs` を付けたとき: 安全制約に関わる観点をケースも spec も確かめていなければエラー、そのほかの観点は警告、表に無い BT の ID は警告
- 終了コード: `0` = エラーなし / `1` = エラーあり / `2` = 引数エラー

### `aidlc angular-cases`

人間が作成した受け入れ試験仕様を依存ライブラリなしで解析し、`angular-acceptance-cases.json` と可読チェックリスト `angular-acceptance-cases.md` を出力します。
表（`.xlsx` / `.csv` / `.tsv`）のほか、要求仕様からテストファーストで作ったテスト観点・条件・項目を、見出しと箇条書きの Markdown / テキスト（`.md` / `.txt`）、JSON（`.json`）、YAML（`.yaml` / `.yml`）のまま読めます。どの形から読んでも同じケースの形になります（書き方は [02. 入力物](02-inputs.ja.md#human-acceptance-spec)）。

```bash
aidlc angular-cases <file.xlsx|.csv|.tsv|.json|.yaml|.md|.txt>... [--out <dir>] [--sheet <name>]... [--alias "<header>=<field>"]...
```

| オプション | 内容 |
| --- | --- |
| `--out <dir>` | 出力先ディレクトリ（既定: カレントディレクトリ）。Build & Test では `<record>/construction/build-and-test` を指定 |
| `--sheet <name>` | `.xlsx` で読み込むシート名を限定（複数指定可） |
| `--alias "<header>=<field>"` | 既定にない列見出し・ラベル・キーをフィールドへ割り当て（複数指定可。表・文書・JSON / YAML に共通）。`<field>` は `id`, `category`, `title`, `priority`, `preconditions`, `initialDeviceState`, `mockApi`, `steps`, `expectedUi`, `expectedCss`, `expectedApi`, `notes`, `perspective`, `conditions`, `requirements` のいずれか |

- 終了コード: `0` = 1 件以上抽出成功 / `1` = 0 件または読み込み失敗 / `2` = 引数エラー
- 出力される `angular-acceptance-cases.json` には `sources[].sha256`（元ファイルハッシュ）と `casesSha256`（ケース配列ハッシュ）が記録されます。
- 各ケースには、あれば `perspective`（観点）・`conditions`（条件。観点から受け継いだもの＋ID で参照した条件を「`C-01: 本文`」に展開したもの）・`requirements`（要求 ID）が入ります。無いときは項目ごと出ないので、これらの列が無い既存の表から出るハッシュは変わりません。
- 警告: どの項目からも参照されない条件定義、項目が 1 つも無い観点、手順の無い項目（テストファーストで手順が未記入のとき）を知らせます。

### `aidlc angular-openapi-check`

OpenAPI を単体で検査します（装置モデルや UI Bindings が無くても動きます）。AI に元データから作らせた**たたき台**の、人が決めること（`x-review`）の残りを数え、表にします。
書き方は [装置制御 GUI の手順書 02 §5](device-gui/02-inputs.ja.md#i-03-rest-api-openapi) にあります。

```bash
aidlc angular-openapi-check <openapi.yaml|openapi.json>... [--review <out.md>] [--json]
```

| オプション | 内容 |
| --- | --- |
| `--review <out.md>` | 残っている `x-review` を、人が答える表（安全に関わるものが先頭、根拠の `x-draft-source` 付き）で書き出す |
| `--json` | 検査結果と `x-review` の一覧を JSON 出力 |

- エラー: パースできない、`openapi` が 3.x でない、`paths` が無い、`operationId` が無い・重複、応答が無い、**`x-review` が残っている**
- 警告: `servers` が無い、`operationId` が lowerCamelCase でない、2xx が無い、装置を変える操作にエラー応答が無い・エラー本文に `code` が無い・送る数値に範囲が無い
- `angular-device-check` も、装置モデルの `apiSpecs` に `x-review` が残っていればエラーにします。
- 終了コード: `0` = エラーなし / `1` = エラーあり / `2` = 引数エラー

### `aidlc angular-device-check`

装置制御 GUI の**装置モデル**（`device-model.yaml`。装置の状態・コマンド・安全制約 `SAF-*`・エラー表・`timing`）を検査し、
OpenAPI・`## UI Bindings`・受け入れケースまで安全制約がつながっているかを確かめます。書き方と使う工程は [装置制御 GUI の手順書](device-gui/README.ja.md) にあります。

```bash
aidlc angular-device-check <device-model.yaml> [--bindings <frontend-components.md>]... [--cases <angular-acceptance-cases.json>] [--record <record dir>] [--matrix <out.md>] [--json]
```

| オプション | 内容 |
| --- | --- |
| `--bindings <file>` | UI Bindings と突き合わせる（複数指定可）。コマンドを呼ぶ要素の `enabledWhen` が `allowedIn` と合うか、確認必須のコマンドに確認ダイアログと「実行」「キャンセル」（どちらも `on.press`。「キャンセル」は装置のコマンドを送らない。キャンセルの通知を呼ぶかはダイアログごとに UI Bindings で決める）があるか、非常停止にガードや確認が無いか |
| `--cases <json>` | `angular-cases` が出した JSON と突き合わせる。すべての `SAF-*` を要求 ID に持つケースがあるか、各コマンドの要求を期待するケースがあるか。要求のパスは OpenAPI の `servers` のベースパス込みで完全一致（`servers` が無ければ末尾一致）、期待する送信本文の項目は要求スキーマにあるか、モック応答の状態コードは宣言済みか |
| `--record <dir>` | AI-DLC の記録から `construction/*/functional-design/frontend-components.md` と `construction/build-and-test/angular-acceptance-cases.json` を集める |
| `--matrix <out.md>` | 安全制約 × コマンド × 画面要素 × ケースの追跡表（`safety-matrix.md`）を出力 |
| `--json` | 検査結果を JSON 出力 |

- 検査の段階: 装置モデル自体 → OpenAPI（モデルの `apiSpecs`。複数の文書で同じ `operationId` はエラー）→ UI Bindings → 受け入れケース。渡したものまで検査し、`checked` に出します。
- UI Bindings を渡したとき、どの画面要素も呼ばないコマンド（装置モデルに `ui: none` と理由が無いもの）と、表に残っている `x-review` はエラーです。
- 終了コード: `0` = エラーなし / `1` = エラーあり / `2` = 引数エラー

### `aidlc angular-boundary-check`

人が P1 で承認した境界（Reuse = 変更しない / Append-only = 追記だけ）を、`git diff` で機械的に確かめます。**読むだけで、戻しはしません**（直すのは人か、失敗分類 B に従うエージェント）。

```bash
aidlc angular-boundary-check [--base <ref>] [--from <project.md|plan.md>]... [--json]
```

| オプション | 内容 |
| --- | --- |
| `--base <ref>` | 比べる起点（既定 `HEAD` = まだコミットしていない変更）。P7 のゲートでは P7 を始める前のコミットを渡す |
| `--from <file>` | 境界の一覧を読むファイル（既定は `aidlc/spaces/*/memory/project.md`）。`- Reuse（変更しない）:` / `- Append-only（追記だけ）:` で始まる行（バッククォートで囲んだグロブ）と、計画の `## Change Impact Map` の表の Reuse・Append-only の行を読む |
| `--json` | 結果を JSON 出力 |

- エラー: Reuse に当たるファイルの変更（追加・削除・未追跡の新規ファイルを含む）、Append-only に当たるファイルの削除行（並べ替えも削除として出る）、雛形のまま（`<…>`）の境界
- 警告: `package.json`・ロックファイルの変更、境界の一覧が見つからない
- 終了コード: `0` = エラーなし / `1` = エラーあり / `2` = 引数エラー・`git diff` の失敗

### `aidlc angular-as-is-scan`

LLM なしの graphify が数えない Angular の構造を、`path:line` 付きで挙げます（graphify は `.html` テンプレートを文書として扱い、OpenAPI も読まないため）。
P1 の codekb がそれらに触れているかを `--check` で突き合わせます。

```bash
aidlc angular-as-is-scan [--wrapper <ClassName>]... [--out <file.md>] [--json]
aidlc angular-as-is-scan --check <codekb のファイルかフォルダ>... [--wrapper <ClassName>]...
```

| 挙げるもの | 読み方 | `--check` で codekb に要る語 |
| --- | --- | --- |
| ルート | `Routes` / `RouterModule.forRoot/forChild` の `path` と `component` / `loadChildren` / `redirectTo` | 部品のクラス名か、遅延読み込みのモジュールのパス |
| コードで開くダイアログ | `.open(SomeComponent` | 部品のクラス名 |
| 参照されない部品 | テンプレートのセレクタ・ルート・ダイアログ・`bootstrap`・他のコード（モジュールの宣言と spec を除く）のどれにも出ない `@Component` | 部品のクラス名（死蔵か、動的に作るかを書く） |
| 直接の HTTP 呼び出し | `HttpClient`（と `--wrapper` のクラス）を型に持つフィールドの `.get/.post/.put/.patch/.delete/.request(` | そのファイルのパスか名前 |

- 正規表現による読み取りで、TypeScript の構文木は使いません（プラグインは依存を持たない）。見落としの無い証明ではなく、読み漏れを見つける検算です。
- 終了コード: `0` = 一覧を出した・`--check` で漏れなし / `1` = `--check` で漏れあり / `2` = 引数エラー

### `aidlc atlas-graph`

`codebase-atlas` プラグインのツールです。既存リポジトリのソースファイルを `graphify`（tree-sitter AST、LLM なし、オフライン）で独立カウントし、codekb の引用と網羅性を検証します。

```bash
# 1. ソースファイル一覧のグラフを構築（aidlc/codebase-atlas/graph/<repo>/ に出力）
aidlc atlas-graph build [--repo <repo>] [--graphify <command>] [--no-report]

# 2. codekb の引用実在とファイル網羅性を検証（ファイルは一切変更しない）
aidlc atlas-graph check [--repo <repo>] [--codekb <folder>] [--json]
```

| オプション | 内容 |
| --- | --- |
| `--repo <repo>` | codekb 上のリポジトリ名（省略時はプロジェクトフォルダ名） |
| `--codekb <folder>` | 検証対象の codekb フォルダ（公開前のステージングフォルダ等） |
| `--graphify <command>` | `graphify` 実行コマンドの上書き |
| `--no-report` | `build` 時の追加レポート生成を省略 |
| `--json` | `check` 結果を JSON で出力 |

- 終了コード（`check`）: `0` = 両チェック合格 / `1` = 指摘あり / `2` = 引数エラー

---

## 2. センサー一覧（すべて advisory）

各センサーは対応ステージのゲート直前に自動実行され、指摘があれば AI へ返して修正を促します。

| センサー名 | プラグイン | 発火ステージ・対象成果物 | 検査内容 |
| --- | --- | --- | --- |
| `atlas-citations` | `codebase-atlas` | `reverse-engineering`（codekb 各成果物） | 記載されたすべての `path:line` がリポジトリ内に実在するファイル・行番号であるか検証。根拠引用が 0 件の成果物は警告 |
| `atlas-coverage` | `codebase-atlas` | `reverse-engineering`（`component-inventory.md`） | `graphify` が数えた全ソースファイル（AI-DLC 自身のファイルを除く）がいずれかの `**Paths**:` または `## Outside Components` に含まれるか検証。グラフ未作成時は `not_checked` で通過 |
| `angular-ui-bindings` | `angular` | `functional-design`（`frontend-components.md`。`bindingsFile:` の指す先も）<br>`code-generation`（`code-summary.md`） | Functional Design で Level 1〜3（表の整合・OpenAPI・モックアップ `data-ui-id`（押せるのに ID の無い要素も）・要件 ID・`x-review` の残り）を検証。Code Generation でさらに Level 4（生成テンプレート内の `data-ui-id` / `uiId`）を照合 |
| `angular-test-integrity` | `angular` | `code-generation`（`code-summary.md`）<br>`build-and-test`（`build-and-test-summary.md`） | プロジェクト内の `*.spec.ts` / `*.test.ts` から `.skip`, `.only`, `xit`, `fit`, `test.fixme`, `waitForTimeout`, `force: true` と、失敗しようのない確かめ（`catch` で投げ直さない `try` の中・`.catch(` 付き・`if (false)` の下・`return` の後・確かめの無いテスト）を検出し該当行を報告。行内の `angular-test-integrity: allow` では指摘は消えない（人がゲートで判断） |
| `angular-acceptance-gate` | `angular` | `build-and-test`（`build-and-test-summary.md`） | `angular-acceptance-results.json`（および `angular-acceptance-cases.json`）を読み、全ケースに合格テスト `[<case id>]` があること、skip 0 件、未知ケース ID 0 件、元ファイルと変換 JSON の SHA-256 不変、全 `@<ui-id>` が UI Bindings に存在することを検証。`report` に Playwright の JSON レポートを指せば合否はそこから読み、合格ケースの全期待（UI・CSS・API）に実行中の注記 `aidlc-verified` があるかも突き合わせる（無ければ「自己申告」と指摘） |

---

## 3. トラブルシューティング

| 症状・メッセージ | 原因 | 対処法 |
| --- | --- | --- |
| `aidlc --help` に `angular-*` や `atlas-graph` が出ない | プラグインがまだ合成（compose）されていない、またはプロジェクトで無効化されている | Claude / Codex は新規セッションを開く。Kiro 等は `aidlc engine plugin sync` を実行。無効なら `aidlc engine plugin select aidlc,angular,codebase-atlas && aidlc engine plugin sync` |
| `aidlc doctor` で `Angular CLI MCP server configured` が advisory になる | MCP 設定がまだ書かれていない（または `@angular/cli < 20.2`） | MCP を使う場合は `aidlc angular-mcp`（CLI が 20.2 未満なら `--bridge`）を実行。使わない場合はそのまま無視して問題ない。詳しくは [05](05-angular-mcp.ja.md#troubleshooting) |
| `aidlc angular-mcp` が「既存設定と異なる」と表示して書き込まない | 同名 `angular-cli` の別設定が既にある（上書き防止仕様） | 既存の MCP 設定ファイルを確認し、不要なら手動削除してから再実行する |
| `aidlc angular-cases` で `.xls` ファイルがエラーになる | 旧バイナリ Excel 形式（`.xls`）は非対応 | Excel / LibreOffice 等で `.xlsx` 形式で保存し直してから実行する |
| `aidlc angular-cases` で `No case found` になる | 表では見出し行に「ID 列 ＋（手順・期待結果・条件のいずれかの列）＋ 既知の列もう 1 つ」が無い。文書では項目がテスト ID（`ST-001` のように英字で始まり、`-` か `_` と数字を含む）で始まっていない | 列見出し・ラベルを [02. 入力物](02-inputs.ja.md#human-acceptance-spec) の既定名に合わせるか、`--alias "<見出し>=<field>"` を指定する |
| `angular-ui-bindings` で `data-ui-id` 不一致エラーが出る | モックアップ HTML、UI Bindings 表、生成テンプレートのいずれかで ID が抜けている／余分にある | 装飾用の要素なら `## UI Bindings` の `static:` に追加、操作・検証対象なら `elements:` とテンプレート双方に同じ `data-ui-id` を揃える |
| `can be pressed or typed into but has no data-ui-id` | デザイン HTML の押せる要素に ID が無い（デザイナーの HTML には付いていないのがふつう） | `aidlc angular-ui-ids <html> --assign <n>=<ui-id> --write --record <map>` で付ける。画面の一部でない要素は `--ignore <n>=<理由>`。差し替えた HTML には `--apply <map>` |
| `still marked for review (x-review)` | 対応表がまだたたき台 | `--review <out.md>` の表に人が答え、反映した項目の `x-review` だけを消す |
| `is called by no screen element; bind it, or list it under unbound:` | `--coverage` で、OpenAPI の操作をどの画面も呼んでいない | 画面に要るなら対応表に足す。要らないなら `unbound: { <operationId>: "<理由>" }` |
| `angular-acceptance-gate` でハッシュ不一致が出る | 変換後に元の試験仕様ファイルや `angular-acceptance-cases.json` が編集された | AI がテストを通すために書き換えていないか確認する。人間が意図して仕様を更新した場合は `aidlc angular-cases` を再実行してテストをやり直す |
| `build-and-test` で同じケースが 3 回失敗して止まった | 無限ループ防止の上限に到達した | AI が提示した失敗分類（B / D / A / R / T / E）を確認し、仕様の曖昧さ・環境問題・モック条件を人間が判断して指示を出す |
| `reverse-engineering` で `graphify` 未導入の 1 行メッセージが出る | ローカルに `graphify` が入っていない（任意機能） | 網羅検算を使いたい場合のみ `uv tool install git+https://github.com/sun-flat-yamada/graphify@14f35e381cab8d0ae10824a336114a907c288146` を導入する。不要ならそのまま進めてよい |

---

## プラグイン自体のテスト（メンテナー向け）

この fork の開発環境でプラグインのテストと品質検査を走らせるコマンドです。

```bash
bun scripts/package.ts
bun test plugins/angular/tests/plugin.test.ts
bun test plugins/codebase-atlas/tests/plugin.test.ts
bun run check
```
