# Frontend Components: dashboard（実例: Functional Design が書く成果物の見本）

> この文書は AI が Functional Design（Step 4a）で書き、人がゲートで承認する成果物の見本です。
> `aidlc angular-bindings-check` と `aidlc angular-device-check --bindings` がこのまま通ります（`## UI Bindings` は I-10 の対応表を `bindingsFile:` で指す）。

## Components

| Component | 役割 | 種類（Angular 12） |
| --- | --- | --- |
| `DashboardPageComponent` | 画面全体。装置状態・警報のポーリング、コマンドの送信、画面状態の管理 | `DashboardModule` に宣言、`OnPush` |
| `ConfirmDialogComponent` | 確認ダイアログ（既存の共通部品 `shared/ui/confirm-dialog` を流用） | 既存・Reuse |
| `DeviceApiService` | `/device/*` の 6 操作 | 新規。既存の `ApiClient` ラッパー経由 |
| `AlarmApiService` | `/alarms*` の 2 操作 | 新規。同上 |
| `DeviceStatusStore` | 状態の 1 秒ポーリングと鮮度（`stale`）の判定を 1 か所にまとめる | 新規。`BehaviorSubject` |

## Expression vocabulary

`state`（画面の状態）、`device.state`・`device.stale`・`device.doorClosed`（`DeviceStatusStore` が持つ装置の状態）、
`form.<field>`・`form.valid`、`alarms.unacknowledged`（未確認の警報 ID の配列）。

## UI Bindings

対応の正本は I-10 の対応表 `docs/device-gui/bindings/dashboard.ui-bindings.yaml`（人が確定した入力）。ここには写さず、指すだけにする。
変えたいところは、表を直さず質問にする（Assumptions の A-…）。

```yaml
bindingsFile: docs/device-gui/bindings/dashboard.ui-bindings.yaml
```

## Messages

| id | 文言（`device-model.yaml` の `errors`・要件から一字一句） |
| --- | --- |
| `message.interlock` | 扉が開いています。扉を閉めてから操作してください。 |
| `message.stateConflict` | 現在の装置状態ではこの操作はできません。 |
| `message.busy` | 装置が処理中です。しばらくしてから再度操作してください。 |
| `message.failed` | 操作に失敗しました。 |
| `message.statusFailed` | 操作に失敗しました。 |
| `message.estopSent` | 非常停止を送信しました。 |
| `message.estopFailed` | 非常停止を送信できませんでした。装置の非常停止ボタンを押してください。 |
| `fieldErrors`（setpoint） | 設定温度は 20〜80 ℃ の整数で入力してください。 |

## Assumptions

- A-01: `message.estopSent` と `message.estopFailed` の文言は要件に無かったため、装置担当に確認して決めた（2026-12-04、REQ-DASH 1.1 に追記予定）。
- A-02: 409 は `ApiError.code` で `interlock`（`INTERLOCK_DOOR_OPEN`）と `state-conflict`（`STATE_CONFLICT`）に分ける（`device-model.yaml` の `errors`）。
