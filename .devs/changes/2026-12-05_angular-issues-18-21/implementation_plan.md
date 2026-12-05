# 実装計画: Issue #18〜#21（Angular 版の検査の抜け穴と Angular 12 ガイドの不整合）を検証し、確かなものを直す

## 目的

`fork/custom-for-angular` について起票された Issue #18〜#21 を現行コードと突き合わせた。確かだった問題を直し、
事実と違った点は Issue に理由を書いて閉じる。差分は従来どおり `plugins/angular/` と `docs/angular/` だけに置く。

## 検証の結果（要約）

| Issue | 項目 | 判定 |
| --- | --- | --- |
| #19 | 1 複数 `apiSpecs` の重複 `operationId` を `angular-device-check` が黙って上書き | 確か（bindings 側だけ検出していた） |
| #19 | 2 `confirms` / `cancels` を `press` 以外でも受け付け、キャンセル側の `call` も通る | 確か |
| #19 | 3 `servers[].url` を見ずに末尾一致でパスを照合 | 確か（`/wrong/v99/device/x` も一致） |
| #19 | 4 受け入れケースの `mockApi` の状態コード・`expectedApi` の本文を契約と照合しない | 確か |
| #18 | 1 結果 JSON の自己申告だけで判定し、期待値が実際に確かめられたかを見ない | 確か |
| #18 | 2 行内の `allow` 印で何でも消せる / `try-catch`・`if (false)` で握り潰した確かめを見ない | 確か |
| #18 | 3 ブラウザのミューテーション検査 | 見送り（センサーはテストを実行しない。手順で補う） |
| #20 | 1 Angular 12 で Node 16 を範囲外とするのは誤り | 事実と違う（angular.dev の互換表は 12.2.x も `^12.14.0 \|\| ^14.15.0`。engines も `^16` を書いていない） |
| #20 | 2 `aidlc angular-mcp` が Angular 12 で壊れた設定を書く | 事実と違う（20.2 未満では何も書かずに止まる）。ガイドの説明文がそれと食い違うので直す。ブリッジの自動化は審査中の PR #10 の範囲 |
| #20 | 3 ルートの「末尾に 1 行」でワイルドカード `**` の後ろに入る | 確か |
| #20 | 4 ポーリングでの入力中の上書き・`form.value` の欠落・Karma のカバレッジ要約 | 確か（ガイドに注意が無い） |
| #20 | 5 Reuse / Append-only の境界が目視だけ | 確か |
| #21 | graphify `--code-only` で `.html` テンプレートと OpenAPI が抜ける | 確か（検証済みコミットの `detect.py` / `yaml_config.py` で確認） |

## 方針

1. **#19 `angular-device-lib.ts`**
   - Level 2 で `apiSpecs` をまたぐ重複 `operationId` をエラーにする。
   - 確認の答え（`confirms` / `cancels`）は `on.press` だけを数え、それ以外のイベントに付いていればエラー。`cancels` を持つ動作に `call` があればエラー。
   - `operationsOf` が `servers[0].url` のパス部分を `basePath` として持つ。ケースの要求パスは、`basePath` があれば `basePath + path` と完全一致、
     無ければ従来どおり末尾一致（基準が無いので）。
   - Level 4 で、ケースの `mockApi` が契約の操作に当たれば状態コードが宣言済みか（`default` があれば可）、当たらなければ警告。
     `expectedApi` の本文のキーが要求スキーマに無ければエラー。
2. **#18 センサー**
   - `angular-test-integrity`: 行内の `angular-test-integrity: allow` で指摘を消さない（印付きは「人がゲートで決める」と添えて報告）。
     軽い字句走査で、`catch` で投げ直さない `try` の中の `expect`、`.catch(` で受けた `expect`、`if (false)` 等の下の `expect`、`expect` の無いテストを報告する。
   - `angular-acceptance-gate`: 結果ファイルの `report` に Playwright 公式 JSON レポーターの出力を指せば、テストの状態はそこから読む（自己申告の `tests` は使わない）。
     ケースファイルがあるときは、各ケースの `expectedUi` / `expectedCss` / `expectedApi` の件数分だけ、テスト実行中に付いた注記
     `aidlc-verified: <case>:ui:<i>`（`css` / `api`）が揃っているかを突き合わせる。`report` が無ければ「状態が自己申告」と指摘する。
   - キットの skill `device-gui-e2e` と Build and Test の手順に、確かめた後に注記を付ける補助関数と `--reporter=json` を書く。
   - センサーをゲートで止める設定（チームが昇格させる方法）を README に書く。
3. **#20 ガイドと境界検査**
   - 04 §2・skill `device-gui-angular12-impl`: ルートは `**` の直前に足す。04 §4・§8: `dirty` の間はポーリングで上書きしない、`getRawValue()`、
     `[disabled]` を `formControlName` に付けない。04 §7: Karma の `json-summary`。01 §5 の説明をコマンドの実際の振る舞いに合わせる。01 §1 に Node 16 の扱いを一言。
   - 新コマンド `aidlc angular-boundary-check`: `project.md` の「Reuse」「Append-only」行のパターンを読み、`git diff --numstat <base>` で
     Reuse の変更と Append-only の削除行をエラーにする（読み取りだけ。戻さない）。P7 のチェックリストと skill で使う。
4. **#21 P1 の検算**
   - 新コマンド `aidlc angular-as-is-scan`: ルート（`path` → `component` / `loadChildren`）、`.open(` で開くダイアログ、
     どこからも参照されない `@Component`、`HttpClient` 等の直接呼び出しを `path:line` 付きで列挙する。`--check <codekb...>` で、
     各項目が P1 の成果物に書かれているかを突き合わせる（書かれていなければエラー）。
   - 01 §4・03 P1・skill `device-gui-as-is` に、graphify は `.html` と OpenAPI を数えないこと、テンプレートのセレクタ検索とこのコマンドを併用することを書く。
     P7 で Append-only に触れる前に `graphify explain` で呼び出し元を見る一文を足す。

## 変更しないもの

`core/`・`harness/`。既存の正しい入力（実例）の判定結果（実例は引き続きエラー 0）。

## 確かめ方

`bun test plugins/angular/tests/plugin.test.ts`（反例ごとのテストを足す）、`bun run check`、別コンテキストの反証レビュー。
