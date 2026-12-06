# 受け入れケース: 運転ダッシュボード（テストファースト）

> 要件（REQ-DASH）と装置モデル（SAF-*）から、実装より前に人が書く。`aidlc angular-cases` が読む。
> 書いたあとは AI に変えさせない（変換時の SHA-256 で変更を検知する）。変えるときは人が直して変換し直す。

## 観点: 装置状態の表示
要求ID: FR-DASH-01, FR-DASH-02
優先度: 高

### ST-DASH-001 待機中を表示する
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - GET /api/v1/alarms -> 200 {"items":[]}
- 手順:
  1. /dashboard を開く
- 期待結果:
  - @device-state-badge に「待機中」
  - @chamber-temp に「25.0 ℃」
  - @door-indicator に「扉: 閉」
  - @alarm-empty に「発生中の警報はありません」

### ST-DASH-002 運転中の色と扉の開を表示する
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"running","temperature":61.25,"setpoint":60,"doorClosed":false,"updatedAt":"2026-12-04T10:00:00Z"}
  - GET /api/v1/alarms -> 200 {"items":[]}
- 手順:
  1. /dashboard を開く
- 期待結果:
  - @device-state-badge に「運転中」
  - @chamber-temp に「61.3 ℃」
  - @door-indicator に「扉: 開」
- 期待CSS:
  - @device-state-badge { background-color: rgb(22, 163, 74) }
  - @door-indicator { color: rgb(245, 158, 11) }

## 観点: 運転開始のインターロックと確認
要求ID: FR-DASH-03
優先度: 高

### 条件
- C-01: 待機中で扉が閉じている
- C-02: 待機中で扉が開いている

### ST-DASH-010 扉が開いていると運転開始を押せない
- 要求ID: SAF-001
- 条件: C-02
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":false,"updatedAt":"2026-12-04T10:00:00Z"}
- 手順:
  1. /dashboard を開く
- 期待結果:
  - @start-button が無効
  - POST /api/v1/device/run/start は送信されない

### ST-DASH-011 確認ダイアログの「実行」で運転開始を送る
- 要求ID: SAF-002
- 条件: C-01
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/run/start -> 202 {"accepted":true,"state":"preparing"}
- 手順:
  1. /dashboard を開く
  2. @start-button を押す
  3. @start-confirm に「運転を開始しますか？」が出たら @start-confirm-ok を押す
- 期待結果:
  - @start-confirm が閉じる
- 期待APIリクエスト:
  - POST /api/v1/device/run/start

### ST-DASH-012 確認ダイアログの「キャンセル」では何も送らない
- 要求ID: SAF-002
- 条件: C-01
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
- 手順:
  1. /dashboard を開く
  2. @start-button を押す
  3. @start-confirm-cancel を押す
- 期待結果:
  - @start-confirm が閉じる
  - @start-button が有効
  - POST /api/v1/device/run/start は送信されない

### ST-DASH-013 装置がインターロックで拒否したら文言を出す
- 要求ID: SAF-001
- 条件: C-01
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/run/start -> 409 {"code":"INTERLOCK_DOOR_OPEN","message":"door open"}
- 手順:
  1. /dashboard を開く
  2. @start-button を押す
  3. @start-confirm-ok を押す
- 期待結果:
  - @message-area に「扉が開いています。扉を閉めてから操作してください。」
- 期待APIリクエスト:
  - POST /api/v1/device/run/start

## 観点: 一時停止・再開・停止
要求ID: FR-DASH-04, FR-DASH-05
優先度: 高

### ST-DASH-020 運転中に一時停止を送る
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"running","temperature":60.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/run/pause -> 202 {"accepted":true,"state":"paused"}
- 手順:
  1. /dashboard を開く
  2. @pause-button を押す
- 期待結果:
  - @resume-button が無効
- 期待APIリクエスト:
  - POST /api/v1/device/run/pause

### ST-DASH-021 一時停止中に再開を送る
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"paused","temperature":60.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/run/resume -> 202 {"accepted":true,"state":"running"}
- 手順:
  1. /dashboard を開く
  2. @resume-button を押す
- 期待APIリクエスト:
  - POST /api/v1/device/run/resume

### ST-DASH-022 停止は確認の「実行」で送る
- 要求ID: SAF-002
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"running","temperature":60.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/run/stop -> 202 {"accepted":true,"state":"stopping"}
- 手順:
  1. /dashboard を開く
  2. @stop-button を押す
  3. @stop-confirm に「運転を停止しますか？」が出たら @stop-confirm-ok を押す
- 期待APIリクエスト:
  - POST /api/v1/device/run/stop

## 観点: 非常停止
要求ID: FR-DASH-06
優先度: 最高

### ST-DASH-030 運転中に非常停止を確認なしで即座に送る
- 要求ID: SAF-003
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"running","temperature":60.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/emergency-stop -> 202 {"accepted":true,"state":"stopping"}
- 手順:
  1. /dashboard を開く
  2. @estop-button を押す
- 期待結果:
  - @stop-confirm が表示されない
  - @message-area に「非常停止を送信しました。」
- 期待APIリクエスト:
  - POST /api/v1/device/emergency-stop

### ST-DASH-031 通信途絶中でも非常停止を押せる
- 要求ID: SAF-003
- API応答:
  - GET /api/v1/device/status -> 503 {"code":"BUSY","message":"busy"}
  - POST /api/v1/device/emergency-stop -> 202 {"accepted":true,"state":"stopping"}
- 手順:
  1. /dashboard を開く
  2. @stale-banner が出るまで待つ
  3. @estop-button を押す
- 期待結果:
  - @estop-button が有効
- 期待APIリクエスト:
  - POST /api/v1/device/emergency-stop

## 観点: 通信途絶と二重送信の防止
要求ID: NFR-DASH-02, NFR-DASH-03
優先度: 高

### ST-DASH-040 状態を 3 秒読めないと通信途絶を出して操作を止める
- 要求ID: SAF-004
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - GET /api/v1/device/status -> 503 {"code":"BUSY","message":"busy"}
- 手順:
  1. /dashboard を開く
  2. 以降の状態取得がすべて 503 のまま 3 秒以上待つ
- 期待結果:
  - @stale-banner に「通信が途絶えています」
  - @start-button が無効
  - @setpoint-apply-button が無効
  - @estop-button が有効

### ST-DASH-041 一時停止の応答待ちの間は他のコマンドを送らない
- 要求ID: SAF-005
- 条件: 一時停止の応答を 2 秒遅らせる
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"running","temperature":60.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - POST /api/v1/device/run/pause -> 202 {"accepted":true,"state":"paused"}
- 手順:
  1. /dashboard を開く
  2. @pause-button を押す
  3. 応答が返る前に @stop-button を押す
- 期待結果:
  - @stop-button が無効
- 期待APIリクエスト:
  - POST /api/v1/device/run/pause

## 観点: 温度設定
要求ID: FR-DASH-07
優先度: 中

### ST-DASH-050 範囲外の設定温度は送らない
- 要求ID: SAF-006
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
- 手順:
  1. /dashboard を開く
  2. @setpoint-input に 85 を入力する
- 期待結果:
  - @setpoint-error に「設定温度は 20〜80 ℃ の整数で入力してください。」
  - @setpoint-apply-button が無効
  - PUT /api/v1/device/setpoint は送信されない

### ST-DASH-051 範囲内の設定温度を送る
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"idle","temperature":25.0,"setpoint":40,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - PUT /api/v1/device/setpoint -> 200 {"state":"idle","temperature":25.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:01Z"}
- 手順:
  1. /dashboard を開く
  2. @setpoint-input に 60 を入力する
  3. @setpoint-apply-button を押す
- 期待APIリクエスト:
  - PUT /api/v1/device/setpoint {"setpoint":60}

## 観点: 警報
要求ID: FR-DASH-08
優先度: 中

### ST-DASH-060 未確認の警報をすべて確認済みにする
- API応答:
  - GET /api/v1/device/status -> 200 {"state":"fault","temperature":82.0,"setpoint":60,"doorClosed":true,"updatedAt":"2026-12-04T10:00:00Z"}
  - GET /api/v1/alarms -> 200 {"items":[{"id":"al-1","code":"A-102","severity":"critical","message":"槽内温度上限","raisedAt":"2026-12-04T10:42:05Z","acknowledged":false}]}
  - POST /api/v1/alarms/ack -> 200 {"items":[{"id":"al-1","code":"A-102","severity":"critical","message":"槽内温度上限","raisedAt":"2026-12-04T10:42:05Z","acknowledged":true}]}
- 手順:
  1. /dashboard を開く
  2. @alarm-ack-button を押す
- 期待結果:
  - @alarm-row に「A-102」
  - @device-state-badge に「異常」
- 期待CSS:
  - @device-state-badge { background-color: rgb(220, 38, 38) }
- 期待APIリクエスト:
  - POST /api/v1/alarms/ack {"ids":["al-1"]}
