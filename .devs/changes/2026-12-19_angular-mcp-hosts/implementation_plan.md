# 実装計画: angular-mcp の Copilot・opencode の書き込み先をハーネス名で選び、導入手順のパスを直す（#40）

## 目的

PR #30 で足した Copilot・opencode の MCP 設定の書き込み先は、ハーネスディレクトリ `.github`・`.opencode` で選んでいたが、
AI-DLC の Copilot と opencode はどちらも `.aidlc` を使うので一度も選ばれない。Copilot の書き込み先（`.vscode/mcp.json`）も
GitHub Copilot CLI が読まないファイルだった。導入手順（`docs/angular/01-setup.ja.md`）は存在しないパスを指していた。

## 方針

1. `configTarget(harnessDir, harnessName)`: `.aidlc` のときはハーネス名（`AIDLC_HARNESS_NAME`）で分ける。
   `copilot` → `.mcp.json`（`mcpServers`。Copilot CLI がプロジェクトで読むファイル）、それ以外（`opencode`・名前なし）→ `opencode.json`（`mcp`）。
   名前なしを opencode に倒すのは、core の `runtimeHarnessName()` の既定と同じ。`.github`・`.opencode`・`json-servers` を外す。
2. `angular-mcp.ts`・`angular-doctor.ts` はハーネス名を渡す。
3. テストは実際の組（`.aidlc` + `copilot`／`opencode`／名前なし）で書く。
4. `01-setup.ja.md`: Cursor・opencode・Copilot の投影はホストのプラグイン（`.cursor-plugin/`・`.opencode-plugin/`・`.plugin/`）で、
   ホストのプラグイン導入の後、`aidlc engine plugin sync --plugin-root <フォルダ>` で合成すると書く。MCP の表を直す。

## 確かめ方

`bun test plugins/angular/tests/plugin.test.ts`、`bun run check`、`bash tests/run-tests.sh --unit --filter 't-docs-links-reach-a-page|t-comment-pointer-lint'`。
