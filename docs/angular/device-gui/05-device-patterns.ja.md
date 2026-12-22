# 05. 装置制御のパターン集

[← 04. Angular 12 での書き方](04-angular12.ja.md) | [次: 06. skills と prompts →](06-skills-and-prompts.ja.md)

装置制御 GUI で繰り返し出てくる型を、**装置モデル（人が定義）→ UI Bindings（AI が書き人が承認）→ 受け入れケース（人が書く）→ Angular 12 の実装**の 4 つに写した一覧です。
装置担当・テスト担当・開発者が同じ言葉で話すための表で、skills もこの型に従って書きます。実例の ID（`SAF-001` など）は [example/](example/README.ja.md) のものです。

---

## DP-01 装置状態の同期（ポーリング）

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `state.values`・`state.source: { call: getDeviceStatus, path: $.state, poll: 1s }`・`timing.requestTimeout` |
| UI Bindings | 状態を表示する要素に `source: { call: getDeviceStatus, poll: 1s, path: $.state }` と `map`（値 → CSS クラス）。同じ `call` の要素は 1 本の流れを共有する |
| ケース | 各状態の表示名と色（`期待CSS`）。モックで状態を作る |
| 実装 | 画面に 1 つの `DeviceStatusStore`（[04 §3](04-angular12.ja.md#device-state-store-polling)）。`exhaustMap` で前の要求を待つ。画面を離れたら止める |

注意: GUI は**装置の状態を自分で推測して進めない**（「開始を送ったから運転中のはず」としない）。表示は常に読んだ値で、コマンドの後は読み直す。

> **SSE (`EventSource`) / WebSocket を使う場合**: 装置のプッシュ配信を受ける場合も「画面に 1 つのストア」「最後の受信時刻から `staleAfter` で鮮度判定（ハートビート途絶で `stale`）」の原則は同じです。切断時は指数バックオフで再接続し、再接続直後に最新状態を再取得します。10Hz 以上の高頻度テレメトリを受ける場合は `NgZone.runOutsideAngular()` 内で受信して `auditTime` / `throttleTime` で画面更新を間引き、変化時のみ Angular ゾーンへ戻します。

## DP-02 コマンドの一生（受付と完了を分ける）

```mermaid
stateDiagram-v2
  [*] --> ready
  ready --> confirming: 確認必須のコマンド
  confirming --> ready: キャンセル（送らない）
  confirming --> sending: 実行
  ready --> sending: 確認なしのコマンド
  sending --> ready: 202 受付（状態を読み直す）
  sending --> ready: 4xx / 5xx（文言を出す）
  sending --> ready: タイムアウト（文言を出す。再送しない）
```

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `commands.<op>.expect: { state: [...], within: 10s }`（受け付け後に装置が至るべき状態と時間） |
| UI Bindings | 画面の状態 `ready` / `sending`、`on.press.transition: sending`、`success` と `errors.<kind>` の行き先 |
| ケース | 受付（202）の後の表示、各エラーの文言、`expect.within` を過ぎても状態が変わらないときの表示（決めていれば） |
| 実装 | 受付と完了を混同しない。完了は状態の読み直しで知る。**自動で再送しない** |

## DP-03 インターロック（条件が整わないと操作させない）

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `safety.SAF-001: { kind: interlock, statement: ... }`、コマンドの `safety: [SAF-001]`、エラー表 `interlock: { http: [409], codes: [INTERLOCK_DOOR_OPEN], message: ... }` |
| UI Bindings | `enabledWhen: "... && device.doorClosed && ..."`、`errors.interlock: { show: message.interlock }` |
| ケース | 条件が整わないと押せない（`@start-button が無効`、要求は送信されない）／装置が拒否したら文言が出る（409 のモック） |
| 実装 | 画面で押せなくする**だけでなく**、装置の拒否も扱う（画面の判定と装置の判定がずれる瞬間がある） |

## DP-04 確認ダイアログ

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `commands.<op>.confirm: required`、`safety.SAF-002: { kind: confirm }` |
| UI Bindings | 操作に `confirm: { dialog: start-confirm, message: "運転を開始しますか？" }`。ダイアログの「実行」に `on: { press: { confirms: start-button } }`、「キャンセル」に `cancels: start-button` |
| ケース | 「実行」で送る／「キャンセル」で送らず、ボタンが元に戻る |
| キャンセルをバックエンドに伝えるとき | いつも伝えるわけではない。デザインのダイアログの操作仕様と OpenAPI（キャンセルの通知の操作があるか）を突き合わせて、**ダイアログごとに** UI Bindings で決める（装置モデルには書かない）。伝えるダイアログの「キャンセル」は `on: { press: { cancels: start-button, call: cancelConfirmation } }`。ケースは「キャンセルで通知を送り、コマンドは送られない」の両方を書く。通知に確認したコマンドそのものや他の装置コマンドを使わない（`angular-device-check` がエラーにする）。決めきれなければ `x-review`（`safety: true`） |
| 実装 | 既存の確認ダイアログ部品を流用する。文言は一字一句。ダイアログ表示中にポーリングで状態が変わり、許されない状態になったら「実行」を押せなくする（`enabledWhen` を再評価） |

## DP-05 非常停止

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `commands.emergencyStop: { allowedIn: any, priority: emergency }`、`safety.SAF-003: { kind: emergency }` |
| UI Bindings | `enabledWhen`・`confirm` を付けない。`transition` も付けない（画面の `sending` に巻き込まない） |
| ケース | どの状態でも確認なしで即座に送る。**通信途絶中・他のコマンドの送信中でも押せる** |
| 実装 | 二重送信防止の流れ（`exhaustMap`）を通さない。**送った要求は取り消さない**（`timeout`・`takeUntil` で購読を外すと `HttpClient` が要求を中止する。画面の破棄でも同じ）。応答が遅い・失敗したら「装置の非常停止ボタンを押してください」を出す（遅いときの知らせは要求とは別のタイマーで）。**知らせはアプリ共通の場所に出し、画面を離れても残す**（[書き方](04-angular12.ja.md#emergency-stop-notice)）。GUI の非常停止は**機械の非常停止の代わりではない**ことを要件に書いておく |

## DP-06 通信途絶・データの鮮度

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `state.staleAfter: 3s`、`safety.SAF-004: { kind: stale }` |
| UI Bindings | `device.stale` でバナーを `visibleWhen`、非常停止以外の全コマンドの `enabledWhen` に `!device.stale` |
| ケース | 状態の取得が失敗し続けたら 3 秒後にバナーが出て、操作が止まり、非常停止は押せる |
| 実装 | 最後に読めた時刻から判定する（失敗の回数でなく時間で）。古い値は消さずに薄く表示するか、要件に従う |

## DP-07 二重送信・同時操作の防止

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `safety.SAF-005: { kind: lockout }`、対象のコマンドの `safety` に並べる |
| UI Bindings | 画面の状態 `sending` の間は対象のコマンドの `enabledWhen` を偽にする（`state == 'ready'`） |
| ケース | 応答を遅らせたモックで、送信中に他の操作を押せない |
| 実装 | `exhaustMap`。操作パネル側からの操作で状態が変わることもあるので、書き込みの後は読み直し、画面の入力値を装置の値で上書きするかを要件で決める |

## DP-08 設定値（範囲・単位・刻み）

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `safety.SAF-006: { kind: limit }`。範囲そのものは OpenAPI の schema（`minimum`・`maximum`・`multipleOf`） |
| UI Bindings | 入力の `bind: body.setpoint`・`validate`、範囲外のときの文言要素 |
| ケース | 境界値（下限・下限−1・上限・上限+1）。範囲外は送らない |
| 実装 | `Validators.min/max` と整数の検査。単位の換算（℃ ⇄ 内部値）があるなら 1 か所の関数にする。キー入力ごとに送らない |

## DP-09 警報・イベントの一覧

| 層 | 書き方 |
| --- | --- |
| 装置モデル | 確認操作のコマンド（`ackAlarms`）。警報の重要度で画面の色を変えるなら要件に書く |
| UI Bindings | `kind: list` に `source: { call: listAlarms, poll: 2s, path: $.items }`。代表の行に `alarm-row`、空のとき `alarm-empty` |
| ケース | 一覧の表示、空の表示、確認の要求（未確認の ID だけを送る） |
| 実装 | `*ngFor` に `trackBy: id`（ポーリングで行が作り直されてちらつかないように） |

## DP-10 権限と保守モード

| 層 | 書き方 |
| --- | --- |
| 装置モデル | `safety.SAF-xxx: { kind: permission }`、保守モードの状態（`maintenance`）と、そこでだけ許すコマンド |
| UI Bindings | `visibleWhen` / `enabledWhen` に `user.role`・`device.state == 'maintenance'` |
| ケース | 権限の無い利用者には出ない・押せない。保守モード以外では保守のコマンドを押せない |
| 実装 | 既存の認証・権限の仕組みを流用する（P1 の流用カタログ） |

## DP-11 検索・読取の進行中キャンセル（`switchMap` と `exhaustMap` の使い分け）

| 層 | 書き方 |
| --- | --- |
| 装置モデル | 副作用の無い GET 操作（履歴検索・ログ取得など）は `commands` に書かない（読み取り専用） |
| UI Bindings | 条件変更イベント（`change` / `submit`）に GET の `call` と `debounce`（必要なら）を書く |
| ケース | 条件を続けて切り替えたとき、前の応答が遅れて返っても画面が古い結果で上書きされない |
| 実装 | 読み取り専用リクエストは `switchMap` で前の進行中 HTTP 要求を自動中断（`HttpClient` が内部で `Abort` / `unsubscribe`）する。**装置を動かす書き込みコマンドには絶対に `switchMap` を使わず、`exhaustMap`（DP-07）と明確に使い分ける** |

---

## 安全制約を確かめるテスト観点のひな形

テスト担当が観点を立てるときの出発点です（skill `device-gui-test-first` もこれを使います）。

| 観点 | 条件の例 | 項目の例 |
| --- | --- | --- |
| 許される状態でだけ押せる | 装置状態の各値 × 各コマンド | 許される状態で押せる／それ以外で無効 |
| インターロック | 条件が整う／整わない | 整わないと押せない／装置が拒否したら文言 |
| 確認 | 実行／キャンセル | 実行で送る／キャンセルで送らない |
| 非常停止 | 各状態・通信途絶・送信中・応答の遅延・送った直後の画面遷移 | どれでも確認なしで即座に送る。応答が遅くても、画面を離れても要求は中止されない。**遅延・失敗の文言は、移った先の画面でも見える**（閉じるまで残る） |
| 鮮度 | 取得の失敗が続く | 時間後にバナー、操作停止、非常停止は可 |
| 二重送信 | 応答の遅延 | 送信中は他を押せない |
| 範囲 | 下限・上限とその外 | 範囲内は送る／範囲外は送らず文言 |
| エラー表 | 各ステータスと `code` | 文言が一字一句一致 |

---

**次のステップ**: [06. skills と prompts](06-skills-and-prompts.ja.md)
