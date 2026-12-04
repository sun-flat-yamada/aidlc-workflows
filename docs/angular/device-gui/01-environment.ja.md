# 01. 環境と準備

[← 手順書の入口](README.ja.md) | [次: 02. インプットの定義と配置 →](02-inputs.ja.md)

この章は工程 **P0（準備）** の中身です。開発リーダーが 1 回だけ行います。

---

## 1. 前提ツール<a id="prerequisites"></a>

| ツール | 版 | 用途 | 必須 |
| --- | --- | --- | --- |
| Git | 任意の現行版 | 対象リポジトリ。AI-DLC の記録もコミットする | 必須 |
| **アプリ用 Node.js** | Angular 12 の要件: `^12.14.0 \|\| ^14.15.0`（Angular 12.x の互換表。12.2 系も同じ）。プロジェクトの `.nvmrc` 等の固定に従う | `npm ci`・`ng build`・`ng test`・`ng serve` | 必須 |
| **道具用 Node.js** | 22 以上（Angular CLI MCP のブリッジは `^22.22.3 \|\| ^24.15.0 \|\| >=26`。Playwright も新しい Node を要る） | Angular CLI MCP ブリッジ、受け入れ E2E（Playwright） | 推奨 |
| Node のバージョン管理 | nvm / nvm-windows / fnm / Volta のどれか | 2 つの Node を切り替える | 推奨 |
| Bun | AI-DLC の要件どおり | AI-DLC の道具とプラグインのコマンド | 必須（手動コピー版のとき） |
| AI ハーネス | Claude Code / Kiro / Codex CLI / Cursor / opencode / GitHub Copilot CLI のどれか | AI-DLC を動かす | 必須 |
| Chrome / Chromium | 単体テスト（Karma の ChromeHeadless）と E2E が動く版 | `ng test`・Playwright | 必須 |
| Python 3.11.5 以上 + `uv` | — | graphify | 推奨 |

> **Node.js が 2 本要る理由。** Angular 12 は Node 14 までしか支えません（Node 17 以上では `ERR_OSSL_EVP_UNSUPPORTED` でビルドが止まります）。
> Node 16 は `@angular/*` の `engines`（`^12.14.1 || >=14.0.0`）では弾かれず実際に動くことが多いものの、angular.dev の互換表（12.2.x も `^12.14.0 || ^14.15.0`）には無いため、
> `aidlc angular-env` は範囲外として警告します。Node 16 に固定している案件では、その判断を `project.md` に書いてから警告を受け入れます。
> 一方、Angular CLI MCP の `ng mcp`（CLI 20.2 以降）と現行の Playwright は Node 18〜22 以上を要ります。
> アプリはアプリ用の Node で、道具は道具用の Node で動かし、**アプリの依存関係や `NODE_OPTIONS` をいじって合わせることはしません**（`angular` プラグインの規約）。

---

## 2. 対象リポジトリの点検

対象の Angular 12 リポジトリのルート（`angular.json` がある場所）で、アプリ用 Node に切り替えてから確かめます。

```bash
cd /path/to/your-device-gui
nvm use                    # .nvmrc が無ければ: nvm use 14
npm ci
npx ng version             # Angular CLI 12.x / Angular 12.x / Node 14.x であること
npx ng build               # 今のまま通ること（通らないなら機能開発の前に直す）
npx ng test --watch=false --browsers=ChromeHeadless
```

**この時点でビルドや単体テストが通らないときは、AI-DLC を始める前に直します。** 壊れた土台の上では、AI の変更が原因かどうかを区別できません。

---

## 3. AI-DLC とプラグインの導入

[01. 導入手順](../01-setup.ja.md) の §2〜§4 に従って、AI-DLC 本体と `angular`・`codebase-atlas` の 2 つのプラグインを入れ、
対象リポジトリで `aidlc config` を実行します。導入後に確かめます。

```bash
aidlc doctor
aidlc engine plugin list          # angular と codebase-atlas が有効
aidlc --help                      # angular-env / angular-mcp / angular-cases / angular-bindings-check / angular-openapi-check / angular-device-check / angular-ui-ids / angular-binding-tests / atlas-graph
aidlc angular-env                 # Angular 12・TypeScript 4.2〜4.3・Node ^12.14.0 || ^14.15.0、使える API、テストとリントの道具
```

`aidlc angular-env` の出力は以降の工程の前提になります（AI-DLC の reverse-engineering が記録し、コード生成とテストが読みます）。
特に次の行を人が確かめます。

| 行 | Angular 12 での正しい値 | 違ったら |
| --- | --- | --- |
| Node.js range / node on PATH | `^12.14.0 \|\| ^14.15.0` / 範囲内 | `nvm use` で切り替えてからやり直す |
| APIs | NgModule・コンストラクタ注入・`@Input()`/`@Output()`・`*ngIf`/`*ngFor`・RxJS（standalone・`inject()`・signals・`@if` は使わない） | プラグインの版が古い。0.5.0 以上を入れる |
| Unit tests | Karma + Jasmine（`ng test --watch=false --code-coverage`） | プロジェクトが Jest 等なら、そのまま従う |
| E2E | Protractor（非推奨）または無し | [§6](#acceptance-e2e-location) で受け入れ用の E2E を決める |
| Lint | TSLint（非推奨）または angular-eslint、または無し | 機能開発の中で移行しない |

---

## 4. graphify（既存コードの数え直しと索引）<a id="graphify"></a>

`codebase-atlas` プラグインが検証済みのコミットに固定して使います（[01. 導入手順 §6](../01-setup.ja.md#install-graphify)）。

```bash
uv tool install git+https://github.com/sun-flat-yamada/graphify@14f35e381cab8d0ae10824a336114a907c288146
graphify --version
```

- reverse-engineering の中で `aidlc atlas-graph build` が `GRAPHIFY_BACKEND=none`（LLM を呼ばない・外部送信なし）で全ソースを数え、`aidlc/codebase-atlas/graph/<repo>/` に置きます。
- 同じグラフは**どこを読むかを決める索引**にもなります（`graphify explain "DeviceService" --graph <graph.json>` など。使い方は [03. 工程 P1](03-workflow.ja.md#p1-as-is)）。
- **死角**: LLM なしの graphify は `.html`（Angular のテンプレート）を文書として扱い、OpenAPI の YAML も読みません。テンプレートでどの子部品を使っているか、
  画面がどの API を呼ぶかはグラフに無いので、`atlas-coverage` が通っても「この部品は使われていない」とは言えません。
  P1 では `aidlc angular-as-is-scan`（ルート・コードで開くダイアログ・参照されない部品・`HttpClient` の直接呼び出しを `path:line` 付きで挙げ、`--check` で codekb と突き合わせる）とセレクタ検索を併用します。
- 上流の [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify)（PyPI の `graphifyy`）は `/graphify` skill・フック・MCP サーバーも持ちますが、
  ゲートの数え方を固定するため、**この手順書では検証済みコミットの CLI だけを使います**。上流の skill やフックを同じリポジトリに入れる場合は、
  数え直しのグラフ（`aidlc/codebase-atlas/graph/`）とは別の出力先にしてください。

---

## 5. Angular CLI MCP サーバー（ブリッジ方式）<a id="angular-cli-mcp-bridge"></a>

Angular CLI の MCP サーバー（`ng mcp`）は CLI 20.2 で入った機能で、Angular 12 の CLI にはありません。Angular 12 では、
**道具用 Node で動く新しい CLI を版を固定して横で動かす「ブリッジ方式」**を使います。詳しい理由と使えるツールは
[04. Angular 12 での書き方 §6](04-angular12.ja.md#angular-cli-mcp-on-angular-12) にまとめました。

**この版の `aidlc angular-mcp` は Angular 12 では使えません。** このコマンドはプロジェクトの CLI で `ng mcp` を起動する設定だけを書けるため、
プロジェクトの CLI が 20.2 未満なら何も書かずに `` `ng mcp` needs 20.2 or later. Nothing changed. `` と言って止まります（`--bridge` はこの版では受け付けません）。
ブリッジの設定コマンドは、別の変更（`fork/custom-for-angular` で審査中）で入る予定です。入った版では、そのコマンドの説明（`aidlc angular-mcp --help`）に従ってください。

それまでは、ホストの MCP 設定に手で書きます（Claude Code の `.mcp.json` の例。`<NODE22_DIR>` は道具用 Node の `bin`、Windows では `node.exe` のあるフォルダ）。

```json
{
  "mcpServers": {
    "angular-cli": {
      "command": "<NODE22_DIR>/npx",
      "args": ["-y", "@angular/cli@22.3.0", "mcp", "--read-only", "--local-only"],
      "env": { "NG_DISABLE_VERSION_CHECK": "true", "PATH": "<NODE22_DIR>:${PATH}" }
    }
  }
}
```

- `--read-only`（プロジェクトを変える道具を出さない）と `--local-only`（ネットワークを要る道具を出さない）を必ず付けます。ビルド・テスト・開発サーバーは MCP から動かさず、工程ごとに自分のコマンドで動かして出力を証跡にします。
- `NG_DISABLE_VERSION_CHECK=true` が無いと、新しい CLI がワークスペースの Angular 12 の CLI に処理を渡して `"mcp" is invalid` で止まります。
- 初回起動時だけ npm レジストリから CLI を取ります。社内プロキシは `npm config` の設定がそのまま使われます。
- 確認: AI ツールを再起動して「`list_projects` を呼んで、結果をそのまま見せて」と頼み、`frameworkVersion: "12"` とプロジェクト名が返ることを確かめます。

---

## 6. 受け入れ E2E の置き場所を決める<a id="acceptance-e2e-location"></a>

装置制御 GUI の受け入れケースは、**REST の応答をケースごとに差し替え**（モック）、**送られた要求・送られなかった要求を確かめる**必要があります。
Angular 12 の標準の Protractor は非推奨で、ネットワークの差し替えもできません。そこで判断 **D-03** として、次のどちらかを決めます。

| 選択肢 | 内容 | 向いている場合 |
| --- | --- | --- |
| **A. 受け入れ専用の Playwright を別フォルダに置く（推奨）** | `acceptance/` に独自の `package.json` を持つ Playwright を置き、道具用 Node で動かす。アプリは `webServer` でアプリ用 Node の `ng serve` を起動する | 既存の E2E が無い・Protractor だけ。アプリの依存関係に触れずに足せる |
| B. 既存の Cypress / Playwright を使う | 既存の E2E ランナーに受け入れケースを足す | 既存のランナーが Node 14 で動き、ネットワークの差し替えができる |

A の具体的な構成とコマンドは [04. Angular 12 での書き方 §5](04-angular12.ja.md#acceptance-e2e-on-another-node) にあります。
既存の Protractor を移行・削除するのは別の変更で行い、機能開発の中では行いません。

---

## 7. キットを入れる

この手順書の skills・プロンプト・インプットの雛形を、対象リポジトリへ入れます。

```bash
# この fork を取得済みとして（01. 導入手順 §2-2）
bash <aidlc-fork>/docs/angular/device-gui/kit/install.sh /path/to/your-device-gui --host claude --dry-run
bash <aidlc-fork>/docs/angular/device-gui/kit/install.sh /path/to/your-device-gui --host claude
```

| 配置先（対象リポジトリ内） | 中身 | 上書き |
| --- | --- | --- |
| `.claude/skills/device-gui-*/SKILL.md`（ホストごとの場所は [06 §2](06-skills-and-prompts.ja.md#install-per-host)。`--host claude,copilot` のように複数、`--host all` で全部、`--skills-dir <dir>` で任意の場所） | 13 個の skills | 既存は上書きしない（`--force` で上書き） |
| `docs/device-gui/` | インプットの雛形（I-01〜I-10）、CI の雛形（`ci/`）と `README.md`（入力の一覧と準備完了の記録） | 既存は上書きしない |
| `docs/device-gui/prompts/` | 工程 P0〜P9 の依頼文 | 既存は上書きしない |

`install.sh` は対象の `src/`・`package.json`・`angular.json` に触れません。何を置いたかを最後に一覧で出します。
skills の使い方とホスト別の入れ方は [06. skills と prompts](06-skills-and-prompts.ja.md) にあります。

---

## 8. 人が最初に決めること（判断 D-01〜D-05）

AI に推測させないため、次を P0 のうちに決め、`aidlc/spaces/<space>/memory/project.md`（雛形は `docs/device-gui/project-memory.md`）に書きます。

| ID | 決めること | 選択肢と目安 |
| --- | --- | --- |
| D-01 | 既存コードの解析の深さ | **標準**: AI-DLC の reverse-engineering（+ codebase-atlas プラグイン + graphify）。**深い**: 既存アプリの現行仕様書一式が成果物として要る・既存画面を置き換える・テストが乏しい既存挙動を保たねばならないとき、Codebase Atlas の `init.sh --playbook angular-typescript` で別リポジトリに現行仕様を起こす（[03. P1](03-workflow.ja.md#p1-as-is)） |
| D-02 | 機能の単位（Unit）の切り方 | 1 画面 = 1 Unit を基本にする。ダッシュボードが大きいときは「状態表示」「運転操作」「設定」「警報」のように、**同じ API 群を使う塊**で切る |
| D-03 | 受け入れ E2E の置き場所 | [§6](#acceptance-e2e-location) |
| D-04 | 開発中の装置の相手 | ケースごとのモック（E2E）に加えて、手動確認とデモ用に**装置シミュレータ**を置くか（skill `device-gui-simulator`）。実機につなぐ時期と方法 |
| D-05 | 変更してはいけない既存部品（Reuse）と、追記だけ許す配線ファイル（Append-only） | P1 の結果を見て確定する（流用カタログ） |

---

**次のステップ**: [02. インプットの定義と配置](02-inputs.ja.md)
