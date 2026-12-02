# 実装計画: Angular CLI MCP サーバーを古い Angular のプロジェクトでもローカルで使えるようにし、使い方を文書にする

## 目的

AI-DLC を入れたプロジェクトでの開発で、Angular CLI の MCP サーバー（`ng mcp`）をその人のマシンで動かして使う。
今の `aidlc angular-mcp` はプロジェクトの CLI が 20.2 以上のときしか使えず、Angular 12 などの既存プロジェクトでは
「Nothing changed.」で終わる。設定から日々の使い方までを日本語の文書にまとめる。

## 確かめたこと（実機）

- Angular 12 のワークスペース（`@angular/cli` 12.2.18）で `npx --no-install ng mcp` は `"mcp" is invalid` で落ちる。
- 新しい CLI（22.3.0）をそのワークスペースで起動しても、CLI は入っているローカル版（12）に処理を渡すので同じく落ちる。
  `NG_DISABLE_VERSION_CHECK=true` を付けると新しい CLI のまま起動し、`list_projects` は Angular 12 の
  ワークスペース（アプリ・ビルダー・テストフレームワーク・`frameworkVersion: "12"`）を正しく返す。
- そのとき `get_best_practices` は 22 向けの同梱ガイド（standalone 必須など）を返す。版ごとのガイドは
  `@angular/core` 21 以降の `package.json`（`angular.bestPractices`）にしか無いため。古い版には合わない。
- CLI 22.3.0 は Node `^22.22.3 || ^24.15.0 || >=26` が要る。古い Angular のプロジェクトは Node 14/16 等を使うので、
  PATH の `node` のままだと起動できない。npm は bin を PATH の `node` で動かす（npx を別の Node で起動しても同じ）。

## 変更

- `aidlc angular-mcp --bridge [--cli <版>] [--node <node の実行ファイル>]`: プロジェクトの CLI が 20.2 未満（または未導入）の
  とき、版を固定した新しい CLI を「ブリッジ」として登録する。エントリは `bun <harness>/tools/angular-mcp-bridge.ts --cli <版>`。
  既定では従来どおり断り、ブリッジの使い方を案内する（ダウンロードを伴うので本人が選んだときだけ）。
- `tools/angular-mcp-bridge.ts`（MCP ホストが起動するランチャー）: 指定の Node（無ければ PATH の `node`）が CLI の要る
  範囲か確かめ、その Node の npx で `@angular/cli@<版>` を `ng mcp --read-only --local-only` として起動する。
  子プロセスの PATH の先頭にその Node を置き、`NG_DISABLE_VERSION_CHECK=true`・`NG_CLI_ANALYTICS=false` を渡す。
  プロジェクトの Node 切り替え（nvm 等）と独立に動く。
- このコマンドが書いたエントリ（ローカル・ブリッジのどちら）も自分のものとして認識し、切り替え（例: Angular を上げた後に
  ローカルへ）・削除ができるようにする。他人が書いた同名エントリは従来どおり触らない。
- doctor: ローカル・ブリッジどちらのエントリでも「設定済み」とする。ブリッジのまま CLI が 20.2 以上になったら advisory。
- エージェント向け（reverse-engineering・code-generation の寄与、実装ガイド）: ブリッジのときは `list_projects` だけを使い、
  `get_best_practices`・`onpush_zoneless_migration` は版が合わないので使わない。
- 文書: `docs/angular/05-angular-mcp.ja.md`（仕組み・前提・ハーネス別の設定・ローカル/ブリッジの選び方・Node の指定・
  開発での使い方・確認方法・トラブルシュート）。既存の導入手順・コマンド一覧・README.ja.md・プラグイン README・ADOPTION から参照。
- テスト: ブリッジの登録・切り替え・削除・TOML、ランチャーの Node 判定と npx の場所、doctor。

## 検査

`bun test plugins/angular/tests/plugin.test.ts`、`bun tools/aidlc-plugin-validate.ts plugins/angular`、
`bun scripts/package.ts --check`、Angular 12 のフィクスチャでランチャーから `list_projects` を呼ぶ手動確認。

## 対象ブランチ

`fork/custom-for-angular`（Angular 版）。core/・harness/ は変更しない。
