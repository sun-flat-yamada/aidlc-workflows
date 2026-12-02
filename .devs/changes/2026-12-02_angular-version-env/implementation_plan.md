# 実装計画: angular プラグインを対象プロジェクトの Angular / Node.js バージョンに合わせる

## 目的

古い Angular（例: Angular 12 + Node 12/14）のプロジェクトでも、angular プラグインの規約・コマンド・検査が
そのプロジェクトのバージョンで通用するようにする。

## 点検で見つかった問題

1. `memory/rules.md`・実装ガイド・code-generation の寄与が standalone・`inject()`・signals・`input()`/`output()`・
   `@if`/`@for`・`loadComponent`・`provideHttpClient()` を無条件に要求している。Angular 12 にはどれも無く
   （14〜17.3 で導入）、「プロジェクトの Angular バージョンに従う」という同じファイルの規則と衝突する。
2. 検証ループのコマンドが新しい unit-test ビルダー前提（`ng test --coverage`）。Karma（Angular 20 までの既定）は
   `--code-coverage --watch=false`、Angular 12 の新規プロジェクトには `ng lint` のビルダーも無い（TSLint 削除）。
3. プロジェクトが要る Node.js のバージョン（`.nvmrc`・`.node-version`・`.tool-versions`・`engines`・`volta`、
   入っている `@angular/core` の `engines`、Angular の互換表）を誰も確かめない。Angular 12 を Node 22 で
   `ng build` すると OpenSSL エラー（`ERR_OSSL_EVP_UNSUPPORTED`）で落ちるが、それを環境問題 E として報告するだけになる。
4. AI-DLC 自身は bun で動くのでプロジェクトの Node を切り替えても影響しない、ということがどこにも書かれていない。

## 変更

- コマンド `aidlc angular-env`（`tools/angular-env.ts` + `tools/angular-env-lib.ts`）。読み取り専用。
  Angular の版（入っている版、無ければ package.json の範囲）、必要な Node の範囲（入っている `@angular/core` の
  `engines` → 無ければ互換表）、プロジェクトが固定する Node（.nvmrc 等）と PATH 上の `node` の一致、
  TypeScript、テストランナー・E2E・lint（angular.json のビルダーから）、その版で使える API、
  build / lint / unit-test-with-coverage の実コマンドを出す。`--json`。
- rules・実装ガイド・code-generation / build-and-test / reverse-engineering の寄与・construction の phase rule を
  「`angular-env` が使えると言った API だけ使う。無い版ではその版の書き方（NgModule・コンストラクタ注入・
  `@Input()`・`*ngIf`・`loadChildren`・`HttpClientTestingModule`）」に直す。
- doctor: Angular ワークスペースで PATH の Node が要る範囲から外れていたら advisory。
- テスト: Angular 12 / 17 / 22 のフィクスチャで判定、semver 範囲判定、コマンドの出し分け。

## 検査

`bun test plugins/angular/tests/plugin.test.ts`、`bun tools/aidlc-plugin-validate.ts plugins/angular`、
`bun scripts/package.ts --check`。

## 対象ブランチ

`fork/custom-for-angular`（Angular 版）。core/・harness/ は変更しない。
