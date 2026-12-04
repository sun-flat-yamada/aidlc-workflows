# Frontend Components: dashboard（実例: Functional Design が書く成果物の見本）

> この文書は AI が Functional Design（Step 4a）で書き、人がゲートで承認する成果物の見本です。
> `aidlc angular-bindings-check` と `aidlc angular-device-check --bindings` がこのまま通ります。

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

```yaml
apiSpecs: [docs/device-gui/api/device-api.openapi.yaml]
screens:
  dashboard:
    route: /dashboard
    requirements: [FR-DASH-01, FR-DASH-02, FR-DASH-03, FR-DASH-04, FR-DASH-05, FR-DASH-06, FR-DASH-07, FR-DASH-08, NFR-DASH-02, NFR-DASH-03]
    design: docs/device-gui/design/dashboard.html
    states: [loading, ready, sending, error]
    initial: loading
    onEnter: { call: getDeviceStatus, success: { transition: ready }, errors: { default: { transition: error, show: message.statusFailed } } }
    static: [dashboard-page, alarm-empty]
    elements:
      device-state-badge:
        kind: indicator
        source: { call: getDeviceStatus, poll: 1s, path: $.state }
        map: { idle: badge--idle, preparing: badge--idle, running: badge--running, paused: badge--paused, stopping: badge--paused, fault: badge--fault, maintenance: badge--idle }
      door-indicator:
        kind: indicator
        source: { call: getDeviceStatus, poll: 1s, path: $.doorClosed }
        map: { "true": door--closed, "false": door--open }
      chamber-temp:
        kind: text
        source: { call: getDeviceStatus, poll: 1s, path: $.temperature }
      stale-banner:
        kind: text
        visibleWhen: "device.stale"
      setpoint-input:
        kind: input
        bind: body.setpoint
        validate: "integer 20..80"
        enabledWhen: "!device.stale && ['idle','running','paused'].includes(device.state) && state == 'ready'"
      setpoint-error:
        kind: text
        visibleWhen: "form.setpoint.invalid || lastError == 'validation'"
      setpoint-apply-button:
        kind: button
        enabledWhen: "!device.stale && ['idle','running','paused'].includes(device.state) && state == 'ready' && form.valid"
        on:
          press:
            call: putSetpoint
            request: { setpoint: form.setpoint }
            transition: sending
            success: { transition: ready }
            errors:
              validation: { transition: ready, show: fieldErrors }
              state-conflict: { transition: ready, show: message.stateConflict }
              busy: { transition: ready, show: message.busy }
              default: { transition: ready, show: message.failed }
      start-button:
        kind: button
        enabledWhen: "!device.stale && device.state == 'idle' && device.doorClosed && state == 'ready'"
        on:
          press:
            confirm: { dialog: start-confirm, message: "運転を開始しますか？" }
            call: startRun
            transition: sending
            success: { transition: ready }
            errors:
              interlock: { transition: ready, show: message.interlock }
              state-conflict: { transition: ready, show: message.stateConflict }
              busy: { transition: ready, show: message.busy }
              default: { transition: ready, show: message.failed }
      pause-button:
        kind: button
        enabledWhen: "!device.stale && device.state == 'running' && state == 'ready'"
        on:
          press:
            call: pauseRun
            transition: sending
            success: { transition: ready }
            errors:
              state-conflict: { transition: ready, show: message.stateConflict }
              busy: { transition: ready, show: message.busy }
              default: { transition: ready, show: message.failed }
      resume-button:
        kind: button
        enabledWhen: "!device.stale && device.state == 'paused' && device.doorClosed && state == 'ready'"
        on:
          press:
            call: resumeRun
            transition: sending
            success: { transition: ready }
            errors:
              interlock: { transition: ready, show: message.interlock }
              state-conflict: { transition: ready, show: message.stateConflict }
              busy: { transition: ready, show: message.busy }
              default: { transition: ready, show: message.failed }
      stop-button:
        kind: button
        enabledWhen: "!device.stale && ['running','paused'].includes(device.state) && state == 'ready'"
        on:
          press:
            confirm: { dialog: stop-confirm, message: "運転を停止しますか？" }
            call: stopRun
            transition: sending
            success: { transition: ready }
            errors:
              state-conflict: { transition: ready, show: message.stateConflict }
              busy: { transition: ready, show: message.busy }
              default: { transition: ready, show: message.failed }
      estop-button:
        kind: button
        # 非常停止は無効にしない（SAF-003）。画面の状態・装置の状態・通信途絶のどれでも押せる
        on:
          press:
            call: emergencyStop
            success: { show: message.estopSent }
            errors:
              default: { show: message.estopFailed }
      message-area:
        kind: text
      start-confirm:
        kind: container
        visibleWhen: "confirming == 'start-button'"
      start-confirm-ok:
        kind: button
        on: { press: { confirms: start-button } }
      start-confirm-cancel:
        kind: button
        on: { press: { cancels: start-button } }
      stop-confirm:
        kind: container
        visibleWhen: "confirming == 'stop-button'"
      stop-confirm-ok:
        kind: button
        on: { press: { confirms: stop-button } }
      stop-confirm-cancel:
        kind: button
        on: { press: { cancels: stop-button } }
      alarm-list:
        kind: list
        source: { call: listAlarms, poll: 2s, path: $.items }
      alarm-row:
        kind: text
      alarm-ack-button:
        kind: button
        enabledWhen: "!device.stale && alarms.unacknowledged.length > 0 && state == 'ready'"
        on:
          press:
            call: ackAlarms
            request: { ids: alarms.unacknowledged }
            transition: sending
            success: { transition: ready }
            errors:
              busy: { transition: ready, show: message.busy }
              default: { transition: ready, show: message.failed }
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
