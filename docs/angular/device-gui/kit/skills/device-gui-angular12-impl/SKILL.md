---
name: device-gui-angular12-impl
description: Use in AI-DLC code-generation (plan and implementation) for a device-control GUI in an Angular 12 project, to write Angular 12 code (NgModule, constructor injection, RxJS with the async pipe, *ngIf/*ngFor, @Input/@Output, OnPush) that follows the UI Bindings and device model, reuses the existing API wrapper and shared parts, respects Reuse / Append-only boundaries, and loops build, lint and unit tests on the app's Node until green.
---

# device-gui-angular12-impl: Angular 12 で装置制御の画面を実装する

## いつ使うか

- 工程 P7（AI-DLC の `code-generation`）。計画（Change Impact Map）と実装の両方。
- `angular` プラグインの規約（版に合わせる・`OnPush`・API ラッパー経由・`data-ui-id`・文言の転記・Append-only・テストを弱めない）に加えて使う。

## 最初に読むもの

1. `aidlc angular-env`（Angular 12・TypeScript 4.2〜4.3・Node `^12.14.0 || ^14.15.0`、テストとリントのコマンド）。MCP があれば `list_projects`（Angular 12 では**これ以外の MCP ツールを使わない**。`get_best_practices` は現行版のガイドを返すので従わない）。
2. `aidlc/spaces/<space>/memory/project.md`（版・コマンド・流用する部品・Reuse / Append-only・禁止事項）。
3. P1 の流用カタログ、P5 の `frontend-components.md`（UI Bindings・Messages・Assumptions）、`functional-spec.md`。
4. 装置モデル `docs/device-gui/device/device-model.yaml`（`timing`・`errors`）。

## 書き方（Angular 12）

| 使う | 使わない |
| --- | --- |
| 機能の `NgModule` と `RoutingModule`、`loadChildren` | `standalone: true`、`loadComponent` |
| コンストラクタ注入 | `inject()` |
| `BehaviorSubject` + `async` パイプ、`combineLatest` で画面のモデル（`vm$`）を 1 つにする | `signal`・`computed`・`effect` |
| `*ngIf="vm$ \| async as vm"`・`*ngFor` + `trackBy` | `@if`・`@for`・`@switch` |
| `@Input()`・`@Output()` | `input()`・`output()`・`model()` |
| `HttpClientTestingModule` | `provideHttpClient()`・`provideHttpClientTesting()` |
| RxJS 6 でも動く演算子（`timer`・`exhaustMap`・`switchMap`・`timeout(ms)`・`catchError`・`takeUntil`・`finalize`） | プロジェクトが RxJS 6 なのに 7 専用の書き方 |
| TypeScript 4.2〜4.3 の文法 | `satisfies`・新しい `lib` の関数（`tsconfig` を確かめる） |

## 装置制御の実装の型

- **装置状態のストア**: 画面の `providers` で提供する `DeviceStatusStore`。`timer(0, 周期)` + `exhaustMap` + `timeout` で読み、最後に読めた時刻から `stale$` を出す。画面を離れたら止める。既存のポーリングの仕組みがあればそれを使う。
- **画面のモデル**: UI Bindings の `enabledWhen` / `visibleWhen` を `vm$` の真偽値に**そのまま**写す（`canStart` など）。テンプレートに式を散らさない。
- **コマンド**: 確認 → `exhaustMap` で 1 本の流れ（送信中は次を受け付けない）→ `timeout` → 成功で状態を読み直す → 失敗はエラー表の種類に分けて文言。**自動で再送しない。**
- **非常停止**: 上の流れを通さず、ガードも確認も付けず即座に送る。`disabled` を付けない。要求に `timeout`・`takeUntil` を付けない（購読が外れると `HttpClient` が送信中の要求を中止する）。応答が遅いときの文言は別の `timer`（`timing.commandAck`）で出す。送信と結果の知らせは `providedIn: 'root'` のサービスに置き、アプリの外枠に「閉じる」まで残る知らせを出す（画面だけに出すと、送った直後に画面を移ったとき失敗が誰にも見えない）。
- **エラーの種類**: 既存のエラーの型（`ApiError` など）のステータスと `code` から、装置モデルのエラー表の種類に変える関数を 1 つ作る。
- **文言**: Messages の表から一字一句。定数 1 か所。
- **テンプレート**: デザイン HTML の構造・クラス・文言を写し、UI Bindings の全 `ui-id` を `data-ui-id` で付ける。CSS はデザインから写し、トークン（CSS 変数）を保つ。

## 計画（Change Impact Map）

```markdown
## Change Impact Map
| Zone | Files | Rule |
| --- | --- | --- |
| Reuse | src/app/core/api/api-client.ts, src/app/shared/ui/confirm-dialog/** … | import only; no edit |
| Append-only | src/app/app-routing.module.ts（ルート 1 行。`**` の直前に挿入）, src/app/core/menu/menu-items.ts（1 項目） | add lines; never remove or reorder |
| New / rebuild | src/app/features/dashboard/** | this Unit's files |
| Delete | （無し） | — |

Order: models → API services → DeviceStatusStore → page component (template, styles, vm$) → append-only wiring → unit tests
```

Reuse・Append-only は P1 で人が承認した境界から取る。勝手に広げたり狭めたりしない。

- ルートは `Routes` の末尾ではなく、ワイルドカード `{ path: '**' }` の**直前**に挿入する（後ろに足すと到達しない）。
- 設定値の入力は、`form.dirty` の間ポーリングで上書きしない・本文は `getRawValue()`・有効/無効は TS の `enable()/disable({ emitEvent: false })`（手順書 04 §4「設定値の入力」）。

## 検証の反復（ファイルの塊ごと）

アプリ用 Node に切り替えてから（`nvm use` など）、`project.md` のコマンドで:

```bash
npx ng build
npm run lint            # lint の仕組みがあれば
npx ng test --watch=false --browsers=ChromeHeadless --code-coverage
```

緑になるまで直す。Node の範囲外で落ちたら環境の問題で、コード・依存関係・`NODE_OPTIONS` を変えない。

## 単体テスト

- `<name>.spec.ts` を隣に置く。要素は `[data-ui-id="…"]` で選ぶ。HTTP は `HttpTestingController`。
- 何を確かめるかは、対応表から作ったテストの観点 `binding-tests.md`（`aidlc angular-binding-tests`。P6 で作る）が正本。
  `level` が `component`・`both` の観点を、**1 観点 1 つの `it()`** にし、タイトルの先頭に観点の ID を入れる（`it('BT-start-button-not-in-running: 運転中は運転開始を押せず送らない', ...)`）。
  観点に無いことも確かめてよいが、観点を飛ばさない。
- 中身の目安: 各 API 呼び出しの成功・各エラー種別・その後の画面状態。各 `enabledWhen`（許される状態・許されない状態・`stale`・`sending`）。ポーリングの開始と停止（`fakeAsync`・`tick`・`discardPeriodicTasks`）。
- 受け入れケースに対応するテストはタイトルにケース ID も入れる。
- 書いたら観点の網羅を確かめる。安全に関わる観点（`Safety` 列に `SAF-*` か `allowedIn`）が、受け入れケースにもスペックにも無いとエラーになる。
  ```bash
  aidlc angular-binding-tests docs/device-gui/bindings/*.ui-bindings.yaml --model docs/device-gui/device/device-model.yaml \
    --cases <record>/construction/build-and-test/angular-acceptance-cases.json --specs src --specs acceptance --out <unit の code-generation>/
  ```
- カバレッジ 80/70/80/80 を下げない。`.skip`・`fit`・`xit` を使わない。

## 終わりの条件

- ビルド・lint・単体テスト・カバレッジが緑。`aidlc angular-binding-tests … --specs` がエラー 0。
- `aidlc angular-boundary-check --base <P7 を始める前のコミット>` がエラー 0（Reuse のファイルの変更が無く、Append-only のファイルは追加行だけ）。
- 差分に `standalone:`・`inject(`・`signal(`・`@if (`・`input(`・`provideHttpClient` が無い。
- skill `device-gui-review` の反証レビューの指摘を片付けた。
