---
name: device-gui-as-is
description: Use during AI-DLC reverse-engineering (or when asked to analyse the existing code) of an Angular 12 device-control GUI, to find the existing parts a new device screen must reuse (API client wrapper, error type, interceptors, polling, confirm dialog, toasts, device-state store, routes, menus) and to propose Reuse / Append-only boundaries, every claim with a path:line citation.
---

# device-gui-as-is: 既存の Angular 12 装置 GUI を根拠付きで読み、流用カタログと境界の候補を出す

## いつ使うか

- AI-DLC の `reverse-engineering` の段（工程 P1）。`codebase-atlas` プラグインの手順（`atlas-graph build`、`path:line` の根拠、`**Paths**:`、`atlas-graph check`）に**加えて**使う。
- 既存コードの調べ直しを頼まれたとき。

## 前提として読むもの

1. `aidlc angular-env` の出力（無ければ実行する）。Angular・TypeScript・Node の版、テストとリントの道具。
2. Angular CLI MCP があれば `list_projects`（Angular 12 ではこれ以外の MCP ツールを使わない）。
3. graphify のグラフ（`aidlc/codebase-atlas/graph/<repo>/graphify-out/graph.json`）があれば、`graphify explain` / `path` / `query` で読む場所を絞る。結果は索引であり根拠ではない。
   LLM なしの graphify は `.html` テンプレートと OpenAPI を解析しない。テンプレートでのセレクタの使用（`<app-…>`）と、画面から API への対応はグラフに無い。
4. `aidlc angular-as-is-scan --wrapper <API ラッパーのクラス>` の出力（ルートとその部品・遅延読み込みのモジュール、`.open(` で開くダイアログ、どこからも参照されない `@Component`、`HttpClient`・ラッパーの直接呼び出し）。

## 手順

1. **HTTP の経路を全部挙げる。** `HttpClient` を注入しているクラス、`HttpInterceptor` の実装、`HTTP_INTERCEPTORS` の登録、ベース URL の決め方（`environment.ts`・`proxy.conf.json`）。
   それを包む自前のクラス（API クライアントのラッパー）があれば、その公開メソッドとエラーの型（例 `ApiError` と `kind`／`code`）を書く。
2. **装置に関わる既存の仕組みを挙げる。** 装置状態を読む場所、ポーリング（`interval`・`timer`・`setInterval`）、状態のストア（`BehaviorSubject`・NgRx 等）、
   WebSocket / SSE、装置のエラーコードと文言の対応表。
3. **画面の共通部品を挙げる。** 確認ダイアログ、トースト・通知、ローディング表示、ボタン部品、レイアウト（ヘッダ・メニュー）、フォームの検証部品、権限の判定。
4. **配線のファイルを挙げる。** `app-routing.module.ts`（ルート）、`app.module.ts`（宣言・import・プロバイダ）、メニュー定義、多言語の辞書。
5. **テストの型を挙げる。** 既存の `*.spec.ts` の書き方（`TestBed`・`HttpClientTestingModule`・`fakeAsync`）、E2E の有無とランナー、カバレッジの設定。
6. **部品が使われていないと言う前に**、`*.component.html` とインラインテンプレートをそのセレクタで検索し、ルート・`.open(`・`bootstrap` も見る。
   `angular-as-is-scan` が「参照されない」と挙げた部品は、死蔵か（流用カタログに載せない）、動的に作られるか（根拠付き）を書く。
7. それぞれについて、**事実**（`path:line` 付き）・**推測**（根拠と「推測」の印）・**UNKNOWN**（人への質問）を分けて、codekb に次の 2 つの節を足す。

### 出力 1: 流用カタログ（`## Device GUI reuse catalog`）

| 部品 | 役割 | 場所（path:line） | 使い方（公開 API） | 新しい画面での扱い |
| --- | --- | --- | --- | --- |
| `ApiClient` | REST の共通ラッパー。エラーを `ApiError` にする | `src/app/core/api/api-client.ts:12` | `get<T>(path)`・`post<T>(path, body)` | Reuse（import して使う。変更しない） |

### 出力 2: 境界の候補（`## Boundary candidates`）

| 区分 | ファイル・フォルダ | 理由 |
| --- | --- | --- |
| Reuse（変更しない） | `src/app/core/**`、`src/app/shared/ui/**` | 共通部品。変えると他の画面に波及する |
| Append-only（追記だけ） | `src/app/app-routing.module.ts`、`src/app/app.module.ts`、`src/app/core/menu/menu-items.ts` | 新しい画面の登録だけを足す |
| New（新しく作る） | `src/app/features/<feature>/**` | 新しい画面 |

## 守ること

- **書いていない主張をしない。** すべての事実に `path:line`。開いて確かめていない graphify の推定（`INFERRED`）を事実として書かない。
- **コード・設定・依存関係を変えない。** この段は読むだけ。
- 「無い」と書くときは、何をどう探して無かったか（検索語と範囲）を書く。
- Angular・TypeScript・RxJS の版を上げる提案をしない（別の変更で人が決める）。

## 終わりの条件

- 流用カタログに、HTTP のラッパー（またはラッパーが無いこと）・エラーの型・確認ダイアログ・ポーリングの有無が、根拠付きで載っている。
- 境界の候補が 3 区分で書かれ、UNKNOWN が人への質問として並んでいる。
- `aidlc atlas-graph check` が通っている（graphify が無ければその旨 1 行）。
- `aidlc angular-as-is-scan --wrapper <ラッパー> --check <codekb のフォルダ>` がエラー 0（全ルートの部品、コードで開くダイアログ、参照されない部品、直接の HTTP 呼び出しのファイルに codekb が触れている）。
