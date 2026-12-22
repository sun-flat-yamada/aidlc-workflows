# 04. Angular 12 での書き方

[← 03. 工程別の手順](03-workflow.ja.md) | [次: 05. 装置制御のパターン集 →](05-device-patterns.ja.md)

AI が Angular 12 のプロジェクトに、新しい版の書き方（standalone・`inject()`・signals・`@if`）を持ち込むのが最も多い失敗です。
この章は、AI に守らせる書き方（skill `device-gui-angular12-impl` の中身）と、人がレビューで見る点をまとめます。
`angular` プラグインの版ごとの規約（[実装ガイド](../../../plugins/angular/knowledge/aidlc-developer-agent/angular-implementation-guide.md)）が正本で、ここは装置制御 GUI に寄せた具体です。

---

## 1. 使う API・使わない API

| 目的 | Angular 12 で使う | 使わない（新しい版の API） |
| --- | --- | --- |
| 部品の登録 | 機能ごとの `NgModule`（`declarations`）と `RoutingModule` | standalone コンポーネント（15〜） |
| 依存の注入 | コンストラクタ注入 | `inject()`（14〜） |
| 状態 | コンポーネントのフィールド、`BehaviorSubject`、`async` パイプ | `signal`・`computed`・`effect`（16〜17） |
| 制御フロー | `*ngIf`・`*ngFor`（`trackBy` 付き）・`ng-container` | `@if`・`@for`・`@switch`（17〜） |
| 入出力 | `@Input()`・`@Output()` + `EventEmitter` | `input()`・`output()`・`model()`（17.3〜。安定版は 19〜） |
| 遅延読み込み | `loadChildren: () => import('./dashboard/dashboard.module').then(m => m.DashboardModule)` | `loadComponent`（15〜） |
| HTTP の提供 | `HttpClientModule`（既存の `AppModule` にあるはず）、テストは `HttpClientTestingModule` | `provideHttpClient()`（15〜） |
| フォーム | `ReactiveFormsModule` の `FormGroup` / `FormControl`（型なし。`Validators.min/max/pattern`） | 型付きフォーム（14〜） |
| 変更検知 | `ChangeDetectionStrategy.OnPush`。値は `async` パイプで渡す | zoneless（18〜） |
| RxJS | プロジェクトの版（`^6.5.3 \|\| ^7`）。6 でも動く演算子だけを使う（`timer`・`switchMap`・`exhaustMap`・`timeout(ms)`・`catchError`・`takeUntil`・`shareReplay`） | `timeout({ each })` などの 7 専用の書き方（7 のプロジェクトなら可） |
| TypeScript | 4.2〜4.3 の文法 | `satisfies`（4.9）、`accessor`、新しい `lib` の関数（`Array.prototype.at` など。`tsconfig` の `lib` と `browserslist` を確かめる） |

> レビューの目印: `standalone:`・`inject(`・`signal(`・`@if (`・`input(`・`provideHttpClient` が差分に 1 つでもあれば差し戻します。

---

## 2. ファイル構成（機能 1 つの例）

```text
src/app/features/dashboard/
├── dashboard.module.ts               NgModule（宣言・import）
├── dashboard-routing.module.ts       RouterModule.forChild
├── dashboard-page.component.ts/.html/.scss/.spec.ts
├── device-status.store.ts/.spec.ts   装置状態のポーリングと鮮度（画面ごとに提供）
├── api/
│   ├── device-api.service.ts/.spec.ts    /device/* の operationId ごとのメソッド
│   ├── alarm-api.service.ts/.spec.ts
│   └── device.model.ts                    OpenAPI の schema から作る型
└── (既存の共通部品は import するだけ。コピーしない)
src/app/app-routing.module.ts         ← Append-only（ルートを 1 行足すだけ。ワイルドカード `**` の直前に）
```

**ルートは `{ path: '**' }` の直前に足します。** 既存のアプリの `Routes` の末尾には、ほぼ必ず 404 のフォールバック
`{ path: '**', redirectTo: '…' }` があります。ルーターは上から順に照合するので、その後ろに足したルートには到達しません（`/dashboard` が `**` に吸い込まれる）。
既存の行は変えず、`**` の行の前に新しい行を挿入します（Append-only の「追加行だけ」はそのまま守れます）。

```ts
const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'settings', loadChildren: () => import('./features/settings/settings.module').then((m) => m.SettingsModule) },
  { path: 'dashboard', loadChildren: () => import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule) },  // ← 足した行
  { path: '**', redirectTo: '' },   // 最後のまま
];
```

---

## 3. 装置状態のストア（ポーリングと鮮度）<a id="device-state-store-polling"></a>

装置状態は**画面ごとに 1 か所**で読み、全要素がそれを購読します（要素ごとに別々にポーリングしない。UI Bindings で `source.call` が同じ要素は同じ流れを共有する）。

```ts
// device-status.store.ts（Angular 12 / RxJS 6・7 共通の書き方）
@Injectable()   // 画面の providers で提供し、画面を離れたら破棄する
export class DeviceStatusStore implements OnDestroy {
  private readonly destroy$ = new Subject<void>();
  private readonly lastOk$ = new BehaviorSubject<number | null>(null);
  private readonly status$$ = new BehaviorSubject<DeviceStatus | null>(null);

  readonly status$ = this.status$$.asObservable();
  /** 最後に読めてから staleAfter を超えたら true（SAF-004）。
   *  常時タイマーを回さず成功のたびに 1 回限りの timer を張り直すことで、NgZone の不要な変更検知と初回ロード中の誤点灯を防ぐ。 */
  readonly stale$: Observable<boolean> = this.lastOk$.pipe(
    switchMap(() => concat(of(false), timer(STALE_AFTER_MS).pipe(mapTo(true)))),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor(private readonly api: DeviceApiService) {}

  start(): void {
    timer(0, STATUS_POLL_MS).pipe(
      // 前の要求が返る前に次を投げない（exhaustMap）。1 回の要求には上限時間を付ける
      exhaustMap(() => this.api.getDeviceStatus().pipe(
        timeout(REQUEST_TIMEOUT_MS),
        catchError(() => of(null)),          // 失敗は鮮度で表す。ここで画面を壊さない
      )),
      takeUntil(this.destroy$),
    ).subscribe((s) => {
      if (s) { this.status$$.next(s); this.lastOk$.next(Date.now()); }
    });
  }

  /** コマンドの後は待たずに読み直す（装置の値で画面を上書きする） */
  refresh(): Observable<DeviceStatus> { /* getDeviceStatus して status$$ と lastOk$ を更新 */ }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
}
```

- 周期・上限時間・鮮度の値（`STATUS_POLL_MS` など）は装置モデルの `timing`・`staleAfter` から取り、定数 1 か所にまとめます。
- 既存のアプリにポーリングやストアの仕組みがあれば、**そちらを使います**（P1 の流用カタログ。新しく作ると受け入れで分類 R）。

---

## 4. コマンドの送り方（確認・二重送信の防止・エラー）

```ts
// dashboard-page.component.ts の一部
readonly vm$ = combineLatest([this.store.status$, this.store.stale$, this.screen$]).pipe(
  map(([device, stale, screen]) => ({
    device, stale, screen,
    // UI Bindings の enabledWhen をそのまま 1 か所に写す（テンプレートに式を散らさない）
    canStart: !stale && device?.state === 'idle' && !!device?.doorClosed && screen === 'ready',
    canStop: !stale && (device?.state === 'running' || device?.state === 'paused') && screen === 'ready',
  })),
  shareReplay({ bufferSize: 1, refCount: true }),   // テンプレートと ngOnInit の二重購読を防ぐ
);

private readonly commands$ = new Subject<CommandRequest>();

ngOnInit(): void {
  this.store.start();
  this.commands$.pipe(
    // 送信中は次のコマンドを受け付けない（SAF-005）。非常停止はこの流れを通さない
    exhaustMap((cmd) => {
      this.screen$.next('sending');
      return cmd.send().pipe(
        timeout(REQUEST_TIMEOUT_MS),
        // 最新の装置状態を読み終えてから ready に戻す（読み直し前の二重送信窓を防ぐ）
        switchMap(() => this.store.refresh().pipe(timeout(REQUEST_TIMEOUT_MS), catchError(() => of(null)))),
        map(() => ({ ok: true as const })),
        catchError((e: ApiError) => of({ ok: false as const, kind: toKind(e) })),  // 409 は code で interlock / state-conflict に分ける
        finalize(() => this.screen$.next('ready')),
      );
    }),
    takeUntil(this.destroy$),
  ).subscribe((r) => this.message$.next(r.ok ? null : MESSAGES[r.kind]));
}

onStartPressed(): void {
  // ダイアログ表示中にポーリングで条件が崩れたら「実行」を無効化する（DP-04）
  const canConfirm$ = this.vm$.pipe(map((vm) => vm.canStart), distinctUntilChanged());
  this.confirm.open('運転を開始しますか？', { canConfirm$ })  // 既存の確認ダイアログ（流用）
    .pipe(
      filter((ok) => ok),                                      // 「キャンセル」なら何も送らない（SAF-002）
      withLatestFrom(this.vm$),
      filter(([, vm]) => vm.canStart),                         // 確定直前にも最新状態で再検証する
      takeUntil(this.destroy$),
    )
    .subscribe(() => this.commands$.next({ send: () => this.api.startRun() }));
}

onEmergencyStopPressed(): void {
  // 非常停止は確認なし・ガードなし・送信中でも即座に送る（SAF-003）。
  // 要求は GUI から取り消さない: timeout・takeUntil は購読を外し、HttpClient は送信中の要求を中止してしまう。
  // 送信と結果の知らせはアプリ共通のサービスが持つ。この画面を離れても、要求も知らせも消えない。
  this.estop.send();
}
```

`ngOnInit` には、この画面にいる間の表示（UI Bindings の `show: message.estopSent`・`message.estopFailed`）を足します。

```ts
this.estop.notice$.pipe(filter((n) => n !== null), takeUntil(this.destroy$))
  .subscribe((n) => this.message$.next(n!.text));
```

### 非常停止の送信と知らせ（アプリ共通）<a id="emergency-stop-notice"></a>

結果の文言を画面のコンポーネントだけに出すと、送った直後に別の画面へ移ったとき、失敗しても誰にも見えません。
サービスを `providedIn: 'root'` で 1 つだけ置き、アプリの外枠（`AppComponent`。`router-outlet` の外）に出します。

```ts
// emergency-stop.service.ts（Angular 12 / RxJS 6・7 共通の書き方）
export interface EstopNotice { kind: 'sent' | 'failed'; text: string; }

@Injectable({ providedIn: 'root' })   // 画面の providers に置かない（画面と一緒に破棄される）
export class EmergencyStopService {
  private readonly notice$$ = new BehaviorSubject<EstopNotice | null>(null);
  readonly notice$ = this.notice$$.asObservable();

  constructor(private readonly api: DeviceApiService) {}

  /** 押すたびに送る。送信中でも待たせない */
  send(): void {
    const failed: EstopNotice = { kind: 'failed', text: MESSAGES.estopFailed };
    // 応答が遅いときの「装置の非常停止ボタンを押してください」は、要求とは別のタイマーで出し、応答が来たら取り消す
    const slow = timer(ESTOP_WARN_AFTER_MS).subscribe(() => this.notice$$.next(failed));
    this.api.emergencyStop().subscribe({
      next: () => { slow.unsubscribe(); this.notice$$.next({ kind: 'sent', text: MESSAGES.estopSent }); },
      error: () => { slow.unsubscribe(); this.notice$$.next(failed); },
    });
  }

  /** 操作者が「閉じる」を押したときだけ呼ぶ */
  dismiss(): void { this.notice$$.next(null); }
}
```

```html
<!-- app.component.html -->
<div *ngIf="estop.notice$ | async as n" [attr.role]="n.kind === 'failed' ? 'alert' : 'status'" class="estop-notice">
  {{ n.text }} <button type="button" (click)="estop.dismiss()">閉じる</button>
</div>
<router-outlet></router-outlet>
```

- **知らせは時間でも画面の遷移でも消さない**。消すのは操作者の「閉じる」と、次の応答の結果だけ。
- 既存のアプリに共通の通知（トーストなど）があれば流用する。ただし**自動で消えるもの・画面ごとに破棄されるものは使わない**。
- **ページの再読み込みやタブを閉じる操作では、要求も知らせも失われる**（ブラウザの動作で、GUI からは防げない）。GUI の非常停止は機械の非常停止の代わりではない。

- **非常停止の要求は中止しない**: `timeout`・`takeUntil`・`switchMap` などで購読を外すと、`HttpClient` は送信中の要求を中止する。
  画面を離れても、応答が遅くても、送った要求はそのまま最後まで待ち、結果はアプリ共通の知らせに出す（`ESTOP_WARN_AFTER_MS` は装置モデルの `timing.commandAck` から取る）。
- **コマンドを自動で再送しない**（装置が受け付けたかどうか分からない状態で再送すると二重に動く）。失敗は文言で知らせ、人がもう一度押す。
- 文言は装置モデルのエラー表と UI Bindings の Messages から一字一句写す（`MESSAGES` 定数 1 か所）。
- テンプレートでは `[disabled]="!vm.canStart"`、`data-ui-id="start-button"`、`*ngIf="vm$ | async as vm"`。非常停止のボタンだけは `disabled` を付けない。

### 設定値の入力（ポーリングと Reactive Forms）<a id="setpoint-form-and-polling"></a>

設定値の入力欄（`setpoint-input`）は、装置の現在値を初期値に出しつつ、1 秒ごとのポーリングで書き換わります。次の 3 つを守らないと、
タッチパネルのテンキーで入力している途中の数字が装置の旧い値に戻ったり、送信本文から項目が抜けたりします。

```ts
readonly form = this.fb.group({ setpoint: [null as number | null, [Validators.required, Validators.min(20), Validators.max(80)]] });

ngOnInit(): void {
  // 1. 入力中（dirty）の間はポーリングの値で上書きしない。送信が終わったら markAsPristine() で再び追従させる
  this.store.status$.pipe(filter((s): s is DeviceStatus => !!s), filter(() => !this.form.dirty), takeUntil(this.destroy$))
    .subscribe((s) => this.form.patchValue({ setpoint: s.setpoint }, { emitEvent: false }));
  // 2. 有効・無効は TS 側で切り替える（formControlName の要素に [disabled] を付けない。Angular が警告し、値の扱いがずれる）
  //    vm.canApply は UI Bindings の setpoint-input の enabledWhen を写したもの（vm$ に canStart と並べて足す）
  this.vm$.pipe(map((vm) => vm.canApply), distinctUntilChanged(), takeUntil(this.destroy$))
    .subscribe((ok) => (ok ? this.form.enable({ emitEvent: false }) : this.form.disable({ emitEvent: false })));
}

onApplyPressed(): void {
  // 3. 無効にした項目は form.value から消える。送信本文は getRawValue() から作る
  const { setpoint } = this.form.getRawValue();
  this.commands$.next({ send: () => this.api.putSetpoint({ setpoint: setpoint as number }).pipe(tap(() => this.form.markAsPristine())) });
}
```

---

## 5. 受け入れ E2E を別の Node で動かす<a id="acceptance-e2e-on-another-node"></a>

判断 D-03 = A のときの構成です。アプリの `package.json` と `node_modules` には触れません。

```text
acceptance/
├── package.json            { "private": true, "devDependencies": { "@playwright/test": "<チームで固定した版>" } }
├── playwright.config.ts
├── cases.ts                angular-acceptance-cases.json を読む小さな関数
└── dashboard.spec.ts       1 ケース 1 テスト。タイトルは [ST-DASH-011] …
```

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';
const APP_NODE = process.env.APP_NODE ?? 'node';   // アプリ用 Node（14 系）の実行ファイル
export default defineConfig({
  testDir: '.',
  use: { baseURL: 'http://localhost:4200' },
  webServer: {
    // ng serve をアプリ用 Node で起動する（道具用 Node のまま起動すると ERR_OSSL_EVP_UNSUPPORTED）
    command: `"${APP_NODE}" ../node_modules/@angular/cli/bin/ng serve --port 4200`,
    url: 'http://localhost:4200',
    reuseExistingServer: true,       // 別の端末で ng serve 済みならそれを使う
    timeout: 180_000,
  },
});
```

```bash
cd acceptance
nvm exec 22 npm ci                                   # 道具用 Node
APP_NODE="$(nvm which 14)" nvm exec 22 npx playwright test
```

テストの書き方（skill `device-gui-e2e` が守らせること）:

- REST はケースの `mockApi` どおりに `page.route('**/api/v1/**', …)` で返し、送られた要求をすべて記録する。期待 API は記録と照合し、「送信されない」は記録に無いことを確かめる。
- 要素は `page.locator('[data-ui-id="start-button"]')` だけで選ぶ。繰り返し要素は `.first()` または `nth()`。
- 期待値は `angular-acceptance-cases.json` からテストの実行時に読む（コピーしない）。`toHaveText`・`toBeDisabled`・`toHaveCSS` などの待つ型の確かめ方を使う。
- 時間に関わるケース（通信途絶 3 秒）は `page.clock`（Playwright の時計）で進める。`waitForTimeout` の固定待ちは使わない。
- `test.skip`・`test.only`・`test.fixme`・`force: true` は使わない（`angular-test-integrity` センサーが見つける）。

---

## 6. Angular CLI MCP サーバーを Angular 12 で使う<a id="angular-cli-mcp-on-angular-12"></a>

[angular.dev/ai/mcp](https://angular.dev/ai/mcp) の MCP サーバーは CLI 20.2 以降の機能です。Angular 12 ではブリッジ方式（[01. 環境 §5](01-environment.ja.md#angular-cli-mcp-bridge)）で動かし、ツールは次のように扱います。

| ツール（angular.dev の一覧） | Angular 12（ブリッジ）での扱い | 理由 |
| --- | --- | --- |
| `list_projects` | **使う**。P0・P1・P7 の最初に呼ぶ | `angular.json` からアプリ・ビルダー・テストの種類・`frameworkVersion: "12"` を正しく返す |
| `get_best_practices` | 使わない | 版ごとのガイドは `@angular/core` 21 以降にしか同梱されておらず、現行版向けのガイド（standalone・signals）が返る |
| `onpush_zoneless_migration` | 使わない | zoneless など 12 に無い API を前提に助言する |
| `search_documentation` | 使わない（`--local-only` で出ない） | angular.dev（現行版）を検索する。12 の文書は [v12.angular.io](https://v12.angular.io) を人が参照する |
| `run_target`・`devserver_start` / `stop` / `wait_for_build` | 使わない（`--read-only` で出ない） | ビルドとテストは工程ごとに自分のコマンドで動かし、出力を証跡にする（Node の切り替えも要る） |
| `ai_tutor` | 使わない | 現行版の学習用 |

同じ理由で、angular.dev の **Angular Agent Skills**（[angular.dev/ai/agent-skills](https://angular.dev/ai/agent-skills)）は現行版の書き方を教えるので、Angular 12 のプロジェクトには入れません。
入れている場合は、キットの skill `device-gui-angular12-impl` の規約が優先すると `project.md` に書きます。

---

## 7. 単体テスト（Karma + Jasmine）

```ts
beforeEach(async () => {
  await TestBed.configureTestingModule({
    imports: [HttpClientTestingModule, ReactiveFormsModule],
    declarations: [DashboardPageComponent],
    providers: [DeviceStatusStore, { provide: ConfirmDialogService, useValue: jasmine.createSpyObj('ConfirmDialogService', ['open']) }],
  }).compileComponents();
});

it('[ST-DASH-010] 扉が開いていると運転開始を押せない', fakeAsync(() => {
  fixture.detectChanges();                    // ngOnInit でポーリングを始める
  tick(0);                                    // timer(0, …) は非同期。最初の読み取りはここで出る
  http.expectOne('/api/v1/device/status').flush({ ...IDLE, doorClosed: false });
  fixture.detectChanges();
  expect(el('[data-ui-id="start-button"]').disabled).toBeTrue();

  tick(1_000);                                // 次の周期。扉を閉じると押せる（ガードが状態を見て動くことの裏も取る）
  http.expectOne('/api/v1/device/status').flush({ ...IDLE, doorClosed: true });
  fixture.detectChanges();
  expect(el('[data-ui-id="start-button"]').disabled).toBeFalse();
  discardPeriodicTasks();                     // ポーリングのタイマーを片付ける
}));

it('[ST-DASH-040] 3 秒読めないと通信途絶を出し、非常停止以外を押せない', fakeAsync(() => {
  fixture.detectChanges();
  tick(0);
  http.expectOne('/api/v1/device/status').flush(IDLE);
  fixture.detectChanges();
  expect(el('[data-ui-id="start-button"]').disabled).toBeFalse();

  tick(3_500);                                // 以後の要求には答えない。fakeAsync では Date.now() も進む
  fixture.detectChanges();
  expect(el('[data-ui-id="stale-banner"]')).toBeTruthy();
  expect(el('[data-ui-id="start-button"]').disabled).toBeTrue();
  expect(el('[data-ui-id="estop-button"]').disabled).toBeFalse();
  discardPeriodicTasks();
}));
```

- 要素は `[data-ui-id="…"]` で選ぶ。HTTP は `HttpTestingController`（`expectOne`・`flush`・`verify`）。
- ポーリングと鮮度は `fakeAsync` + `tick` で時間を進めて確かめ、`discardPeriodicTasks()` で終える。`timer(0, …)` は非同期なので、最初の要求は `tick(0)` の後に出る。
- 押せない（`disabled`）だけでなく、条件が整えば押せることも確かめる。押せないことしか見ないテストは、ガードが常に `true` でも通ってしまう。
- 受け入れケースに対応する単体テストには、タイトルにケース ID を書く（追跡のため）。
- 各 API 呼び出しについて、成功・UI Bindings が扱う各エラー種別・その後の画面状態を確かめる。カバレッジの閾値は 80/70/80/80。
- **カバレッジを機械で判定するには、P0 で `karma.conf.js` を確かめる。** Angular 12 の既定は `coverageReporter: { dir: …, subdir: '.', reporters: [{ type: 'html' }, { type: 'text-summary' }] }` で、
  閾値の判定に使う `{ type: 'json-summary' }` がありません（プロジェクトによっては `subdir` がブラウザ名になり、出力先も変わります）。
  `json-summary` を足すか、`check: { global: { statements: 80, branches: 70, functions: 80, lines: 80 } }` を Karma 自身に判定させるかを、
  人の承認を得て P0 で決め、`project.md` に書きます（既存の設定を黙って変えない）。

---

## 8. よくある落とし穴

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| `ng build` が `ERR_OSSL_EVP_UNSUPPORTED` | Node 17 以上で Angular 12 を動かした | アプリ用 Node（14）に切り替える。`NODE_OPTIONS=--openssl-legacy-provider` で回避しない |
| AI が `standalone: true` や `inject()` を書く | 新しい版の知識が優先された | `aidlc angular-env` の結果と skill `device-gui-angular12-impl` を読ませ直す。差分の目印（§1）で差し戻す |
| ポーリングが画面を離れても続く | `takeUntil` が無い・ストアを `providedIn: 'root'` にした | 画面の `providers` で提供し、`ngOnDestroy` で止める |
| `OnPush` で表示が変わらない | フィールドを直接書き換えた | `BehaviorSubject` + `async` パイプにする |
| 新しい画面の URL を開くとホームに戻る | ルートを `{ path: '**' }` の後ろに足した | `**` の直前に挿入する（§2） |
| 入力中の設定値が 1 秒ごとに元に戻る | ポーリングの値を `dirty` のフォームにも `patchValue` した | `!form.dirty` のときだけ反映する（§4） |
| 設定変更が 400 で返る（項目が無い） | 無効にした項目が `form.value` から抜けた | `form.getRawValue()` で本文を作る。`formControlName` に `[disabled]` を付けない（§4） |
| Karma が `ChromeHeadless` を見つけない | CI に Chrome が無い | `CHROME_BIN` を設定する。Puppeteer を足すのは別の変更で |
| Playwright が `ng serve` を起動できない | `webServer` が道具用 Node で ng を動かした | §5 の `APP_NODE` を設定する |

---

**次のステップ**: [05. 装置制御のパターン集](05-device-patterns.ja.md)
