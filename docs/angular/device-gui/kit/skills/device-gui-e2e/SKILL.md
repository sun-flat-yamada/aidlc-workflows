---
name: device-gui-e2e
description: Use when writing or running the acceptance E2E tests of a device-control GUI on an Angular 12 project (test-first before implementation, and in AI-DLC build-and-test), to turn each human-written case in angular-acceptance-cases.json into one Playwright test that mocks the device REST API per case, selects by data-ui-id only, asserts sent and not-sent requests, runs on a separate tools Node while ng serve runs on the app Node, and never weakens an expectation.
---

# device-gui-e2e: 受け入れケースを E2E テストにする（別の Node で動かす）

## いつ使うか

- 工程 P6（テストファースト。実装より前に「赤」を作る）と P8（AI-DLC の `build-and-test` の Step 8a・9a）。
- `angular` プラグインの Step 8a の規則（1 ケース 1 テスト、タイトル `[<ケース ID>]`、`data-ui-id` だけ、REST の差し替え、期待値を弱めない）を、Angular 12 の装置制御 GUI で具体化したもの。

## 置き場所（判断 D-03）

`project.md` の D-03 に従う。既定（A）は受け入れ専用の `acceptance/` フォルダ:

```text
acceptance/
├── package.json         {"private": true, "devDependencies": {"@playwright/test": "<project.md で固定した版>"}}
├── playwright.config.ts webServer はアプリ用 Node で ng serve（APP_NODE）
├── cases.ts             <record>/construction/build-and-test/angular-acceptance-cases.json を読む
├── device-mock.ts       ケースの mockApi を page.route で返し、要求を記録する
├── expect-case.ts       期待を確かめ、確かめた後に注記を付ける補助関数（下の「期待の確かめ方」）
└── <screen>.spec.ts
```

アプリの `package.json`・`node_modules`・`angular.json` は変えない。既存の Cypress / Playwright を使う場合（D-03 = B）はそのランナーに書く。

## 書き方

1. **ケースを読む**: テストの実行時に `angular-acceptance-cases.json` を読み、`for (const c of cases)` ではなく **1 ケース 1 つの `test()`** を書く（タイトル `[ST-DASH-011] 確認ダイアログの「実行」で運転開始を送る`）。期待値は JSON から取る。
2. **装置の差し替え**: `page.route('**/api/v1/**')` で、ケースの `mockApi` を**呼ばれた順**に返す。同じパスが複数あれば順に、最後の 1 件はそれ以降も返す（ポーリングのため）。送られた要求（メソッド・パス・本文）をすべて記録する。モックに無い要求は 501 を返して記録し、テストの最後に「想定外の要求が無い」ことを確かめる。
3. **条件**: ケースの `conditions`・`preconditions` を手順の前に作る（多くは状態取得のモック応答で作る）。応答の遅延など、モックの指示はケースの条件から読む。
4. **手順**: `@<ui-id>` を `page.locator('[data-ui-id="<ui-id>"]')` に。繰り返し要素は `.first()`。手順の無いケースは UI Bindings から手順を起こし、テストのコメントに「UI Bindings から起こした」と書く。
5. **期待**: `@x に「文言」` → `toHaveText`（一致の仕方はケースどおり）、`が無効` → `toBeDisabled`、`が有効` → `toBeEnabled`、`が表示されない` → `toBeHidden`、期待 CSS → `toHaveCSS`、期待 API → 記録に同じメソッド・パスがあり本文がケースの部分を含む、`は送信されない` → 記録に無い。
6. **時間**: 通信途絶などは `page.clock.install()` と `page.clock.runFor(3_500)` で進める。`waitForTimeout` を使わない。
7. **確かめた証跡**: 期待は下の補助関数で確かめる。確かめが通った直後に注記 `aidlc-verified`（`<ケース ID>:ui:<i>`・`:css:<i>`・`:api:<i>`）が付き、
   ゲート（`angular-acceptance-gate`）が Playwright の JSON レポートで全期待の注記がそろっているかを突き合わせる。
   補助関数は `if`・ループ・握りつぶす `try-catch`・早い `return` の中で呼ばない（`angular-test-integrity` が見つける）。
8. **対応表の観点**: 受け入れケースのほかに、対応表から作ったテストの観点 `binding-tests.md`（`aidlc angular-binding-tests`）のうち、
   `level` が `e2e`・`both` で、受け入れケースが覆っていない（`Acceptance cases` 列が **none**）安全の観点を、1 観点 1 つの `test()` にする。
   タイトルは観点の ID から始める（`test('BT-estop-button-stale: 通信途絶中も非常停止を送る', ...)`）。装置の状態は状態取得のモック応答で作る。
   ケース由来のテストと混ぜない（`<screen>.binding.spec.ts` に分ける）。

## 期待の確かめ方（`expect-case.ts`）

```ts
import { expect, type Locator, test } from '@playwright/test';
import type { AcceptanceCase, RequestLog } from './cases';

const verified = (c: AcceptanceCase, kind: 'ui' | 'css' | 'api', i: number) =>
  test.info().annotations.push({ type: 'aidlc-verified', description: `${c.id}:${kind}:${i}` });

/** expectedUi[i] を確かめる。確かめ方（toHaveText / toBeDisabled …）は呼ぶ側が渡す */
export async function expectUi(c: AcceptanceCase, i: number, check: () => Promise<void>): Promise<void> {
  await check();            // 失敗すればここで例外になり、注記は付かない
  verified(c, 'ui', i);
}

export async function expectCss(c: AcceptanceCase, i: number, target: Locator): Promise<void> {
  const e = c.expectedCss[i];
  await expect(target).toHaveCSS(e.property, e.value);
  verified(c, 'css', i);
}

/** expectedApi[i]（「送信されない」を含む）を、記録した要求で確かめる */
export async function expectApi(c: AcceptanceCase, i: number, log: RequestLog): Promise<void> {
  await log.assertExpected(c.expectedApi[i]);
  verified(c, 'api', i);
}
```

```ts
test('[ST-DASH-011] 確認ダイアログの「実行」で運転開始を送る', async ({ page }) => {
  const c = caseOf('ST-DASH-011');
  const log = await mockDevice(page, c);
  // …手順…
  await expectUi(c, 0, () => expect(page.locator('[data-ui-id="device-state-badge"]')).toHaveText(text(c, 0)));
  await expectApi(c, 0, log);
});
```

## 実行

```bash
cd acceptance
APP_NODE="<アプリ用 Node の node 実行ファイル>" PLAYWRIGHT_JSON_OUTPUT_NAME=playwright-report.json \
  npx playwright test --reporter=list,json      # 道具用 Node で
```

`angular-acceptance-results.json` の `report` に、この JSON レポートのパスを書く。ゲートはテストの合否と注記を自己申告の `tests` ではなくこのレポートから読む。

P6 では画面がまだ無いので**全件失敗するのが正しい**。失敗の理由が「要素が無い」であることを確かめる（テスト自身の誤りで落ちていないか）。

観点の取りこぼしを確かめる（単体テストと合わせて、安全の観点がすべてどこかで確かめられていること）:

```bash
aidlc angular-binding-tests docs/device-gui/bindings/*.ui-bindings.yaml --model docs/device-gui/device/device-model.yaml \
  --cases <record>/construction/build-and-test/angular-acceptance-cases.json --specs acceptance --specs src --out <record>/construction/build-and-test/
```

## 失敗の直し方（P8。`angular` プラグインの Step 9a）

| 分類 | 兆候 | 直す場所 |
| --- | --- | --- |
| B 境界 | Reuse のファイルが変わった、Append-only の行が消えた | その変更を戻し、自分の Unit の中か追記で実現 |
| D デザイン | 文言・色・`data-ui-id` の欠落、押せる / 押せない が違う | テンプレート・スタイル・`vm$`（デザインと UI Bindings を基準） |
| A API | 要求のパス・本文が違う、エラーを扱わない | API サービスと要求の組み立て |
| R 流用 | HTTP・ポーリング・確認の重複実装 | 既存の部品に置き換える |
| T テスト | 要素はあるのにセレクタが合わない、待ちの競合 | テストのセレクタ・待ちだけ（**期待値は変えない**） |
| E 環境 | `ng serve` が起動しない、`ERR_OSSL_EVP_UNSUPPORTED` | `APP_NODE` を確かめる。コード・依存・`NODE_OPTIONS` で回避しない |

同じケースが 3 ラウンド直らなければ止めて、分類と根拠を添えて人に出す。結果は `<record>/construction/build-and-test/angular-acceptance-results.json` に書く。

## 守ること

- ケースのファイルと `angular-acceptance-cases.json` を変えない（ハッシュで検知される）。
- `test.skip`・`test.only`・`test.fixme`・`force: true`・固定の待ち時間を使わない。
- 期待値を弱めない（`toContainText` に緩める、確かめを消す、など）。自動化できない期待は、最も近い忠実な確かめ方を書き、理由をコメントに残す。
