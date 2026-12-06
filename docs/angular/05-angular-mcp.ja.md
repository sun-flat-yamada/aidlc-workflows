# 05. Angular CLI MCP サーバーをローカルで使う

AI-DLC を入れた Angular プロジェクトで、Angular CLI 内蔵の MCP サーバー（`ng mcp`）を**自分のマシンで**動かし、
AI エージェントの開発作業に使うための手順と使い方です。設定は `aidlc angular-mcp` コマンドが書きます。

> 表記: `aidlc <command>` はグローバル導入時の書き方です。手動コピー版は `bun <harness-dir>/tools/aidlc.ts <command>`、
> チャット内では `/aidlc <command>`（Codex CLI は `$aidlc <command>`）で同じことができます。

---

## 1. 何が良くなるのか

MCP サーバーを登録すると、AI エージェントが Angular CLI に直接問い合わせて、ワークスペースの事実を**推測せずに**取れます。

| ツール | 中身 | AI-DLC で使う場面 |
| --- | --- | --- |
| `list_projects` | `angular.json` の全アプリ／ライブラリ、種類、ルート、ソースルート、ビルダー、単体テストフレームワーク、スタイル言語、Angular のバージョン | 既存解析（reverse-engineering Step 2a）でプロジェクト地図を作る。コード生成（Step 4a）で Unit が属するアプリを特定する |
| `get_best_practices` | インストール済みの Angular に合った公式のコーディングガイド | コード生成の前に読み、プラグインの一般規約と食い違えばこちらを優先する（**ローカル方式のときだけ**） |
| `onpush_zoneless_migration` | `OnPush` になっていない／zone.js に依存しているコンポーネントの分析 | 既存解析で「変更検知の負債」を事実として記録する（**ローカル方式のときだけ**） |

ビルド・テスト・開発サーバーは MCP から動かしません（`--read-only`）。各段が自分のコマンドで実行し、その出力を証跡にするためです。
angular.dev への問い合わせ（`search_documentation`）も外しています（`--local-only`）。

---

## 2. 仕組み

```mermaid
flowchart LR
  H["AI ツール<br/>(Claude Code / Kiro / Cursor / Codex)"] -- "stdio で起動" --> S["Angular CLI MCP サーバー<br/>ng mcp --read-only --local-only"]
  S -- "読むだけ" --> W["プロジェクト<br/>angular.json / node_modules"]
```

- MCP サーバーは AI ツールが**プロジェクトのディレクトリで**子プロセスとして起動します（stdio）。常駐サービスやポートは使いません。
- 読み取り専用・オフラインです。プロジェクトのファイルは変えません。
- 設定はプロジェクトの MCP 設定ファイルに `angular-cli` という名前で 1 件だけ書きます。他のサーバーの設定や、
  自分が書いていない同名の設定には触りません。

---

## 3. どちらの方式を使うか

プロジェクトに入っている `@angular/cli` のバージョンで決まります（`node_modules/@angular/cli/package.json`）。

| プロジェクトの Angular CLI | 方式 | コマンド | ダウンロード |
| --- | --- | --- | --- |
| 20.2 以上 | **ローカル**（プロジェクト自身の CLI で動かす） | `aidlc angular-mcp` | なし |
| 20.0〜20.1 | CLI を同じメジャー内で 20.2 以上に上げてローカル方式にするのがおすすめ（`npm i -D @angular/cli@^20.2`）。上げられなければブリッジ | — | — |
| 20.0 未満（例: Angular 12） | **ブリッジ**（版を固定した新しい CLI をプロジェクトの横で動かす） | `aidlc angular-mcp --bridge` | 初回起動時に npm から 1 回 |

ブリッジにする理由: `ng mcp` は Angular CLI 20.2 で入った機能で、Angular 12 の CLI では `"mcp" is invalid` で起動しません。
新しい CLI をそのワークスペースで起動しても、CLI は入っている古い CLI に処理を渡してしまうので同じく落ちます。
ブリッジはこれを止め（`NG_DISABLE_VERSION_CHECK=true`）、新しい CLI のまま古いワークスペースを読みます。

### ブリッジでできること・できないこと

Angular 12 のワークスペースで確かめた結果です（CLI 22.3.0）。

| ツール | ブリッジで | 理由 |
| --- | --- | --- |
| `list_projects` | **使える** | アプリ・ビルダー（`@angular-devkit/build-angular:browser`）・テスト（`jasmine`）・`frameworkVersion: "12"` を正しく返す |
| `get_best_practices` | 使わない | 版ごとのガイドは `@angular/core` 21 以降にしか同梱されていないため、現行 Angular 向けのガイド（standalone 必須・signals など）が返る。Angular 12 には合わない |
| `onpush_zoneless_migration` | 使わない | zoneless など、古い版に無い API を前提に助言する |

AI-DLC の段（reverse-engineering・code-generation）と実装ガイドは、`list_projects` が `frameworkVersion` 20 未満を返したら
ブリッジとみなして `list_projects` だけを使うように書いてあります。書き方の規約はプラグインの規約（プロジェクトの版に合わせる）と既存コードが決めます。

---

## 4. 前提

| 項目 | ローカル方式 | ブリッジ方式 |
| --- | --- | --- |
| AI-DLC と `angular` プラグイン | 導入済み（[01. 導入手順](01-setup.ja.md)） | 同左 |
| `angular.json` | プロジェクトのルートにある | 同左 |
| プロジェクトの依存関係 | 導入済み（`npm ci` 等）。CLI が `node_modules` に必要 | 推奨（無いと `list_projects` が Angular のバージョンを出せない） |
| Node.js | プロジェクトが使う Node.js | **MCP サーバー用に** Node.js `^22.22.3 \|\| ^24.15.0 \|\| >=26`（CLI 22.3.0 の要件）。プロジェクトの Node.js とは別でよい |
| `bun` | AI-DLC の前提として入っている | ブリッジのランチャーを `bun` で起動する |
| ネットワーク | 不要 | 初回起動時だけ npm レジストリへ（社内プロキシは `npm config` の設定がそのまま使われる） |

---

## 5. ローカル方式の設定（Angular CLI 20.2 以上）

プロジェクトのルートで実行します。

```bash
npm ci                         # 依存関係が未導入なら
aidlc angular-mcp --dry-run    # 書き込む内容を確認（ファイルは変えない）
aidlc angular-mcp              # 書き込む
```

書き込み先はハーネスごとに決まっています。

| ハーネス | 書き込み先（プロジェクト相対） |
| --- | --- |
| Claude Code (`.claude`) | `.mcp.json` |
| Kiro (`.kiro`) | `.kiro/settings/mcp.json` |
| Cursor (`.cursor`) | `.cursor/mcp.json` |
| Codex CLI (`.codex`) | `.codex/config.toml` |
| その他（opencode / Copilot 等） | 自動では書かない。`aidlc angular-mcp --print` の JSON をホストの設定へ手で追加 |

書かれる内容（Claude Code の例。Windows では `"command": "cmd", "args": ["/c", "npx", ...]` になります）:

```json
{
  "mcpServers": {
    "angular-cli": {
      "command": "npx",
      "args": ["--no-install", "ng", "mcp", "--read-only", "--local-only"]
    }
  }
}
```

`--no-install` なので何もダウンロードせず、プロジェクトの `node_modules` にある CLI を、プロジェクトの Node.js で動かします。

書いたら **AI ツールを再起動する**（または MCP サーバーを再読み込みする）と使えるようになります。続きは [7. 動作確認](#verify)。

---

## 6. ブリッジ方式の設定（Angular CLI 20.2 未満）<a id="bridge-setup"></a>

### 6.1 MCP サーバー用の Node.js を決める

ブリッジの CLI（22.3.0）は Node.js `^22.22.3 || ^24.15.0 || >=26` で動きます。Angular 12 のプロジェクトは Node.js 12／14 などを使うので、
**MCP サーバーだけ新しい Node.js で動かします**。プロジェクトの Node.js 切り替え（nvm・Volta・`.nvmrc` など）はそのままで構いません。

PATH の `node` が要件を満たしていれば指定は不要です。満たさない場合は、要件を満たす `node` の実行ファイルの場所を調べて `--node` に渡します。

| 使っているもの | 実行ファイルの場所の例 | 調べ方 |
| --- | --- | --- |
| nvm-windows | `C:\Users\<you>\AppData\Local\nvm\v22.22.3\node.exe` | `nvm list` で版を確認し、`%NVM_HOME%\v<版>\node.exe` |
| nvm（macOS / Linux） | `~/.nvm/versions/node/v22.22.3/bin/node` | `nvm which 22` |
| Volta | `~/.volta/tools/image/node/22.22.3/bin/node` | `volta install node@22` のあと `volta which node`（プロジェクト外のディレクトリで） |
| fnm | `~/.local/share/fnm/node-versions/v22.22.3/installation/bin/node` | `fnm exec --using=22 node -p process.execPath` |
| 公式インストーラー | `C:\Program Files\nodejs\node.exe` | `where node`（Windows）／`which node` |

> 指定する `node` は、同じインストールに npm が入っているもの（通常の配布物はどれも入っています）にしてください。ランチャーはシンボリックリンクや shim の実体を解決したうえで、その npm の `npx`（`--prefer-offline` 付き）を使います。閉域網で npm に接続できない場合は、別ディレクトリに事前導入した `@angular/cli` の場所を環境変数 `AIDLC_ANGULAR_MCP_CLI_PATH`（またはブリッジ引数の `--cli-path <dir>`）で渡すとダウンロードなしで起動します。

### 6.2 書き込む

```bash
aidlc angular-mcp --bridge --dry-run
aidlc angular-mcp --bridge                                         # PATH の node が要件を満たす場合
aidlc angular-mcp --bridge --node "C:\Users\<you>\AppData\Local\nvm\v22.22.3\node.exe"   # 別の node を使う場合
```

| オプション | 意味 |
| --- | --- |
| `--bridge` | ブリッジ方式で書く |
| `--node <path>` | MCP サーバーを動かす `node` の実行ファイル（`--bridge` を含む） |
| `--cli <x.y.z>` | ブリッジに使う Angular CLI の版（既定 `22.3.0`。20.2.0 以上の正確な版。`--bridge` を含む） |

書かれる内容（Claude Code・`--node` 指定時の例。Windows では `"command": "cmd", "args": ["/c", "bun", ...]` になります）:

```json
{
  "mcpServers": {
    "angular-cli": {
      "command": "bun",
      "args": [".claude/tools/angular-mcp-bridge.ts", "--cli", "22.3.0", "--node", "/home/you/.nvm/versions/node/v22.22.3/bin/node"]
    }
  }
}
```

`angular-mcp-bridge.ts` はプラグインと一緒に入るランチャーで、AI ツールが起動します。次のことをします。

1. 指定の `node`（無ければ PATH の `node`）が CLI の要件を満たすか確かめる。満たさなければ理由と直し方を出して終わる。
2. その `node` の `npx` で `@angular/cli@22.3.0` を取得し（初回だけ。以後は npm のキャッシュ）、`ng mcp --read-only --local-only` を起動する。
3. 子プロセスの PATH の先頭にその `node` を置き、`NG_DISABLE_VERSION_CHECK=true`（古い CLI に処理を渡さない）と
   `NG_CLI_ANALYTICS=false` を渡す。

コマンドは書き込み時にも `node` の版を確かめ、合わなければその旨を 1 行で知らせます（書き込み自体は行います）。

書いたら AI ツールを再起動します。**初回の起動は CLI のダウンロードで数十秒かかる**ことがあります。

---

## 7. 動作確認<a id="verify"></a>

1. **AI ツールで承認・接続を確認する**
   - Claude Code: プロジェクトの `.mcp.json` にあるサーバーは初回に使ってよいか確認されるので許可します。
     チャットで `/mcp` を開くと `angular-cli` が接続済み（connected）と表示されます。ターミナルでは `claude mcp list` でも確認できます
     （許可前は `Pending approval` と表示されます）。
   - Kiro・Cursor・Codex: 各ツールの MCP サーバー一覧で `angular-cli` が有効・接続済みになっていることを確認します。
2. **AI に試しに聞く**（チャットに次のように書きます）

   ```text
   angular-cli MCP の list_projects で、このワークスペースのアプリとライブラリ、Angular のバージョンを一覧にして。
   ```

   `angular.json` のプロジェクト名・ソースルート・ビルダー・テストフレームワークと、`frameworkVersion` が返れば成功です。
3. **`aidlc doctor`**（チャットでは `/aidlc --doctor`）で `Angular CLI MCP server configured` が PASS になっていること。
   ブリッジの場合は `tools/angular-mcp-bridge.ts installed` も PASS になります。

---

## 8. 開発での使い方

### 8.1 AI-DLC の流れの中で（自動）

設定さえしておけば、各段が自分で使います。人が呼び出す必要はありません。

| 段 | 使い方 |
| --- | --- |
| reverse-engineering（Step 2a） | `list_projects` でアプリ／ライブラリの地図を作り、スキャン結果に記録する。ローカル方式なら `onpush_zoneless_migration` で変更検知の負債を事実として記録する |
| code-generation（Step 4a） | 開発エージェントへの依頼に「まず `list_projects` で Unit の属するアプリを特定し、ローカル方式なら `get_best_practices` をワークスペースのパス付きで読む」を加える |
| build-and-test | 使わない。ビルド・lint・テストは段のコマンドで実行する |

MCP サーバーが無くても流れは止まりません。その場合、エージェントは `angular.json` とコードを直接読みます。

### 8.2 チャットで直接頼む（任意）

```text
list_projects で shop アプリのソースルートと単体テストのフレームワークを確認してから、この画面のテストを書いて。
```

```text
（ローカル方式のとき）get_best_practices をこのワークスペースのパスで読んで、src/app/order 配下のコンポーネントが外れている点を挙げて。
```

ブリッジ方式のときは、AI に `get_best_practices` を頼まないでください。現行 Angular 向けの書き方（standalone・signals など）が返り、
Angular 12 のコードには当てはまりません。

---

## 9. 設定ファイルをリポジトリに入れるか

| 方式 | おすすめ |
| --- | --- |
| ローカル | コミットしてよい。パスやマシン固有の値を含まないので、チーム全員が同じ設定で使える |
| ブリッジ（`--node` なし） | コミットしてよい。ただし各自の PATH の `node` が要件を満たす必要がある |
| ブリッジ（`--node` あり） | コミットしない（`--node` の場所は人ごとに違う）。各自が自分のマシンで `aidlc angular-mcp --bridge --node ...` を実行する |

Claude Code で個人だけの設定にしたいときは、書き込んだあと `.mcp.json` をコミット対象から外してください。

---

## 10. Angular を上げたとき・やめたいとき

- **Angular CLI を 20.2 以上に上げた**: `aidlc angular-mcp`（`--bridge` なし）を実行すると、このコマンドが書いたブリッジの設定を
  ローカル方式に置き換えます（`Replaced ...` と表示）。`aidlc doctor` も上げた後にブリッジのままだと advisory で知らせます。
- **ブリッジの CLI の版を変えたい**: `aidlc angular-mcp --cli 21.2.31` のように実行すると置き換えます。
  既定以外の版では `node` の要件を確かめないので、その版の要件（`npm view @angular/cli@<版> engines`）を自分で確認してください。
- **やめたい**: `aidlc angular-mcp --remove`。このコマンドが書いた設定（ローカル・ブリッジどちらも）だけを消します。

---

## 11. トラブルシューティング<a id="troubleshooting"></a>

| 症状・メッセージ | 原因 | 対処法 |
| --- | --- | --- |
| `` `ng mcp` needs 20.2 or later. Nothing changed. `` | プロジェクトの CLI が古い | [6. ブリッジ方式](#bridge-setup) で `--bridge` を付けて実行する |
| `The project's Angular CLI is not installed` | `node_modules` が無い | `npm ci` 等で依存関係を入れてから実行する（ブリッジ方式なら未導入でも書ける） |
| `already has a angular-cli server with other settings; left as it is.` | 自分で書いた・別の手順で書いた同名の設定がある（上書きしない仕様） | その設定が不要なら手で消して再実行する |
| サーバーが起動しない。ログに `angular-mcp-bridge: ... is Node.js v16...; Angular CLI 22.3.0 needs ...` | ブリッジが使う `node` が古い | 要件を満たす `node` を `--node` で指定して `aidlc angular-mcp --bridge --node <path>` を再実行する |
| ログに `angular-mcp-bridge: npm's npx is not beside ...` | 指定の `node` の隣に npm が無い | npm 同梱の Node.js（公式配布物、nvm 等で入れたもの）を指定する |
| ログに `The specified command ("mcp") is invalid` | 古い CLI が起動している（手で書いた `npx -y @angular/cli mcp` など） | `--remove` してから `aidlc angular-mcp --bridge` で書き直す |
| 初回だけ起動がタイムアウトする | CLI のダウンロードに時間がかかった | もう一度接続する。社内プロキシ環境では `npm config get proxy` 等が正しいか確認する。事前に `npx -y -p @angular/cli@22.3.0 ng version` を 1 回実行しておくとキャッシュされる |
| `spawn bun ENOENT` / `spawn npx ENOENT` | AI ツールから `bun` / `npx` が見えない（GUI アプリが別の PATH で動いている） | ターミナルから AI ツールを起動するか、OS のユーザー環境変数の PATH に `bun` / Node.js を入れる |
| サーバーはつながるがワークスペースが見つからない | AI ツールがプロジェクト以外のディレクトリでサーバーを起動している | プロジェクトのルートをワークスペースとして開き直す |
| `Workspace extension with invalid name (defaultProject) found.` がログに出る | Angular 12 の `angular.json` にある `defaultProject` を新しい CLI が知らない | 無害。無視してよい |

---

**関連**: [01. 導入手順](01-setup.ja.md#angular-cli-mcp-setup) ／
[04. コマンド・センサー・トラブルシューティング](04-commands-and-checks.ja.md#aidlc-angular-mcp) ／
設計の背景: [`plugins/angular/ADOPTION.ja.md`](../../plugins/angular/ADOPTION.ja.md#angular-cli-mcp-server)
