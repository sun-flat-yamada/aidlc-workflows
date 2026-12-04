# Test perspectives from the binding table

aidlc angular-binding-tests が対応表（と装置モデル）から書く。手で直さない。テストの題名に ID（`BT-…`）を入れると、その観点を確かめたことになる。

75 perspective(s), 52 of them behind a safety rule.
Covered by acceptance cases: 24; not covered: 51 (36 behind a safety rule).

## dashboard

| ID | Element | Perspective | Level | Safety | Acceptance cases | Specs |
| --- | --- | --- | --- | --- | --- | --- |
| `BT-device-state-badge-shows` | `device-state-badge` | GET /device/status の応答の $.state を device-state-badge に表示する（1s ごと）、値ごとの見た目（map の 7 通り） | component | - | ST-DASH-001, ST-DASH-002, ST-DASH-060 | not checked |
| `BT-door-indicator-shows` | `door-indicator` | GET /device/status の応答の $.doorClosed を door-indicator に表示する（1s ごと）、値ごとの見た目（map の 2 通り） | component | - | ST-DASH-001, ST-DASH-002 | not checked |
| `BT-chamber-temp-shows` | `chamber-temp` | GET /device/status の応答の $.temperature を chamber-temp に表示する（1s ごと） | component | - | ST-DASH-001, ST-DASH-002 | not checked |
| `BT-stale-banner-visible` | `stale-banner` | device.stale のときだけ stale-banner を出す | component | SAF-004 | ST-DASH-031, ST-DASH-040 | not checked |
| `BT-setpoint-input-invalid` | `setpoint-input` | setpoint-input の値が integer 20..80 を満たさないとき、PUT /device/setpoint を送らずエラーを出す | both | SAF-006 | ST-DASH-050 | not checked |
| `BT-setpoint-error-visible` | `setpoint-error` | form.setpoint.invalid \|\| lastError == 'validation' のときだけ setpoint-error を出す | component | - | ST-DASH-050 | not checked |
| `BT-setpoint-apply-button-sends` | `setpoint-apply-button` | setpoint-apply-button を押すと PUT /device/setpoint を送る（本文: setpoint） | both | SAF-006, SAF-005 | ST-DASH-051 | not checked |
| `BT-setpoint-apply-button-not-in-preparing` | `setpoint-apply-button` | 装置状態が preparing のとき setpoint-apply-button は押せず、PUT /device/setpoint を送らない | component | allowedIn | **none** | not checked |
| `BT-setpoint-apply-button-not-in-stopping` | `setpoint-apply-button` | 装置状態が stopping のとき setpoint-apply-button は押せず、PUT /device/setpoint を送らない | component | allowedIn | **none** | not checked |
| `BT-setpoint-apply-button-not-in-fault` | `setpoint-apply-button` | 装置状態が fault のとき setpoint-apply-button は押せず、PUT /device/setpoint を送らない | component | allowedIn | **none** | not checked |
| `BT-setpoint-apply-button-not-in-maintenance` | `setpoint-apply-button` | 装置状態が maintenance のとき setpoint-apply-button は押せず、PUT /device/setpoint を送らない | component | allowedIn | **none** | not checked |
| `BT-setpoint-apply-button-stale` | `setpoint-apply-button` | 通信が途絶えている（device.stale）とき setpoint-apply-button は押せず、PUT /device/setpoint を送らない | both | SAF-004 | ST-DASH-040 | not checked |
| `BT-setpoint-apply-button-sending` | `setpoint-apply-button` | ほかのコマンドの応答を待つ間（画面の状態 sending）は setpoint-apply-button を押せず、PUT /device/setpoint を送らない | component | SAF-005 | **none** | not checked |
| `BT-setpoint-apply-button-error-validation` | `setpoint-apply-button` | PUT /device/setpoint が validation（400） で断られたら fieldErrors を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-setpoint-apply-button-error-state-conflict` | `setpoint-apply-button` | PUT /device/setpoint が state-conflict（409） で断られたら message.stateConflict を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-setpoint-apply-button-error-busy` | `setpoint-apply-button` | PUT /device/setpoint が busy（503） で断られたら message.busy を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-start-button-sends` | `start-button` | start-button を押す、確認ダイアログ start-confirm の start-confirm-ok を押すと POST /device/run/start を送る | both | SAF-001, SAF-002, SAF-005 | ST-DASH-011, ST-DASH-013 | not checked |
| `BT-start-button-confirm-cancel` | `start-button` | start-button を押すと確認ダイアログ start-confirm が出て、start-confirm-cancel では POST /device/run/start を送らない | both | SAF-002 | ST-DASH-012 | not checked |
| `BT-start-button-not-in-preparing` | `start-button` | 装置状態が preparing のとき start-button は押せず、POST /device/run/start を送らない | component | allowedIn | **none** | not checked |
| `BT-start-button-not-in-running` | `start-button` | 装置状態が running のとき start-button は押せず、POST /device/run/start を送らない | component | allowedIn | **none** | not checked |
| `BT-start-button-not-in-paused` | `start-button` | 装置状態が paused のとき start-button は押せず、POST /device/run/start を送らない | component | allowedIn | **none** | not checked |
| `BT-start-button-not-in-stopping` | `start-button` | 装置状態が stopping のとき start-button は押せず、POST /device/run/start を送らない | component | allowedIn | **none** | not checked |
| `BT-start-button-not-in-fault` | `start-button` | 装置状態が fault のとき start-button は押せず、POST /device/run/start を送らない | component | allowedIn | **none** | not checked |
| `BT-start-button-not-in-maintenance` | `start-button` | 装置状態が maintenance のとき start-button は押せず、POST /device/run/start を送らない | component | allowedIn | **none** | not checked |
| `BT-start-button-needs-doorClosed` | `start-button` | device.doorClosed が偽のとき start-button は押せず、POST /device/run/start を送らない | component | SAF-001 | ST-DASH-010 | not checked |
| `BT-start-button-stale` | `start-button` | 通信が途絶えている（device.stale）とき start-button は押せず、POST /device/run/start を送らない | both | SAF-004 | ST-DASH-040 | not checked |
| `BT-start-button-sending` | `start-button` | ほかのコマンドの応答を待つ間（画面の状態 sending）は start-button を押せず、POST /device/run/start を送らない | component | SAF-005 | **none** | not checked |
| `BT-start-button-error-interlock` | `start-button` | POST /device/run/start が interlock（409） で断られたら message.interlock を出す、画面を ready にする | component | - | ST-DASH-013 | not checked |
| `BT-start-button-error-state-conflict` | `start-button` | POST /device/run/start が state-conflict（409） で断られたら message.stateConflict を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-start-button-error-busy` | `start-button` | POST /device/run/start が busy（503） で断られたら message.busy を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-pause-button-sends` | `pause-button` | pause-button を押すと POST /device/run/pause を送る | both | SAF-005 | ST-DASH-020, ST-DASH-041 | not checked |
| `BT-pause-button-not-in-idle` | `pause-button` | 装置状態が idle のとき pause-button は押せず、POST /device/run/pause を送らない | component | allowedIn | **none** | not checked |
| `BT-pause-button-not-in-preparing` | `pause-button` | 装置状態が preparing のとき pause-button は押せず、POST /device/run/pause を送らない | component | allowedIn | **none** | not checked |
| `BT-pause-button-not-in-paused` | `pause-button` | 装置状態が paused のとき pause-button は押せず、POST /device/run/pause を送らない | component | allowedIn | **none** | not checked |
| `BT-pause-button-not-in-stopping` | `pause-button` | 装置状態が stopping のとき pause-button は押せず、POST /device/run/pause を送らない | component | allowedIn | **none** | not checked |
| `BT-pause-button-not-in-fault` | `pause-button` | 装置状態が fault のとき pause-button は押せず、POST /device/run/pause を送らない | component | allowedIn | **none** | not checked |
| `BT-pause-button-not-in-maintenance` | `pause-button` | 装置状態が maintenance のとき pause-button は押せず、POST /device/run/pause を送らない | component | allowedIn | **none** | not checked |
| `BT-pause-button-stale` | `pause-button` | 通信が途絶えている（device.stale）とき pause-button は押せず、POST /device/run/pause を送らない | both | SAF-004 | **none** | not checked |
| `BT-pause-button-sending` | `pause-button` | ほかのコマンドの応答を待つ間（画面の状態 sending）は pause-button を押せず、POST /device/run/pause を送らない | component | SAF-005 | **none** | not checked |
| `BT-pause-button-error-state-conflict` | `pause-button` | POST /device/run/pause が state-conflict（409） で断られたら message.stateConflict を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-pause-button-error-busy` | `pause-button` | POST /device/run/pause が busy（503） で断られたら message.busy を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-resume-button-sends` | `resume-button` | resume-button を押すと POST /device/run/resume を送る | both | SAF-001, SAF-005 | ST-DASH-021 | not checked |
| `BT-resume-button-not-in-idle` | `resume-button` | 装置状態が idle のとき resume-button は押せず、POST /device/run/resume を送らない | component | allowedIn | **none** | not checked |
| `BT-resume-button-not-in-preparing` | `resume-button` | 装置状態が preparing のとき resume-button は押せず、POST /device/run/resume を送らない | component | allowedIn | **none** | not checked |
| `BT-resume-button-not-in-running` | `resume-button` | 装置状態が running のとき resume-button は押せず、POST /device/run/resume を送らない | component | allowedIn | ST-DASH-020 | not checked |
| `BT-resume-button-not-in-stopping` | `resume-button` | 装置状態が stopping のとき resume-button は押せず、POST /device/run/resume を送らない | component | allowedIn | **none** | not checked |
| `BT-resume-button-not-in-fault` | `resume-button` | 装置状態が fault のとき resume-button は押せず、POST /device/run/resume を送らない | component | allowedIn | **none** | not checked |
| `BT-resume-button-not-in-maintenance` | `resume-button` | 装置状態が maintenance のとき resume-button は押せず、POST /device/run/resume を送らない | component | allowedIn | **none** | not checked |
| `BT-resume-button-needs-doorClosed` | `resume-button` | device.doorClosed が偽のとき resume-button は押せず、POST /device/run/resume を送らない | component | SAF-001 | **none** | not checked |
| `BT-resume-button-stale` | `resume-button` | 通信が途絶えている（device.stale）とき resume-button は押せず、POST /device/run/resume を送らない | both | SAF-004 | **none** | not checked |
| `BT-resume-button-sending` | `resume-button` | ほかのコマンドの応答を待つ間（画面の状態 sending）は resume-button を押せず、POST /device/run/resume を送らない | component | SAF-005 | ST-DASH-020 | not checked |
| `BT-resume-button-error-interlock` | `resume-button` | POST /device/run/resume が interlock（409） で断られたら message.interlock を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-resume-button-error-state-conflict` | `resume-button` | POST /device/run/resume が state-conflict（409） で断られたら message.stateConflict を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-resume-button-error-busy` | `resume-button` | POST /device/run/resume が busy（503） で断られたら message.busy を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-stop-button-sends` | `stop-button` | stop-button を押す、確認ダイアログ stop-confirm の stop-confirm-ok を押すと POST /device/run/stop を送る | both | SAF-002, SAF-005 | ST-DASH-022 | not checked |
| `BT-stop-button-confirm-cancel` | `stop-button` | stop-button を押すと確認ダイアログ stop-confirm が出て、stop-confirm-cancel では POST /device/run/stop を送らない | both | SAF-002 | **none** | not checked |
| `BT-stop-button-not-in-idle` | `stop-button` | 装置状態が idle のとき stop-button は押せず、POST /device/run/stop を送らない | component | allowedIn | **none** | not checked |
| `BT-stop-button-not-in-preparing` | `stop-button` | 装置状態が preparing のとき stop-button は押せず、POST /device/run/stop を送らない | component | allowedIn | **none** | not checked |
| `BT-stop-button-not-in-stopping` | `stop-button` | 装置状態が stopping のとき stop-button は押せず、POST /device/run/stop を送らない | component | allowedIn | **none** | not checked |
| `BT-stop-button-not-in-fault` | `stop-button` | 装置状態が fault のとき stop-button は押せず、POST /device/run/stop を送らない | component | allowedIn | **none** | not checked |
| `BT-stop-button-not-in-maintenance` | `stop-button` | 装置状態が maintenance のとき stop-button は押せず、POST /device/run/stop を送らない | component | allowedIn | **none** | not checked |
| `BT-stop-button-stale` | `stop-button` | 通信が途絶えている（device.stale）とき stop-button は押せず、POST /device/run/stop を送らない | both | SAF-004 | **none** | not checked |
| `BT-stop-button-sending` | `stop-button` | ほかのコマンドの応答を待つ間（画面の状態 sending）は stop-button を押せず、POST /device/run/stop を送らない | component | SAF-005 | ST-DASH-041 | not checked |
| `BT-stop-button-error-state-conflict` | `stop-button` | POST /device/run/stop が state-conflict（409） で断られたら message.stateConflict を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-stop-button-error-busy` | `stop-button` | POST /device/run/stop が busy（503） で断られたら message.busy を出す、画面を ready にする | component | - | **none** | not checked |
| `BT-estop-button-sends` | `estop-button` | estop-button を押すと確認なしで即座に POST /device/emergency-stop を送る | both | SAF-003 | ST-DASH-030, ST-DASH-031 | not checked |
| `BT-estop-button-always` | `estop-button` | どの装置状態・画面状態（送信中を含む）でも estop-button は押せる（無効にしない・隠さない） | component | SAF-003 | **none** | not checked |
| `BT-estop-button-stale` | `estop-button` | 通信が途絶えていても estop-button は押せて POST /device/emergency-stop を送る | both | SAF-003 | ST-DASH-031 | not checked |
| `BT-start-confirm-visible` | `start-confirm` | confirming == 'start-button' のときだけ start-confirm を出す | component | - | ST-DASH-011, ST-DASH-012 | not checked |
| `BT-stop-confirm-visible` | `stop-confirm` | confirming == 'stop-button' のときだけ stop-confirm を出す | component | - | ST-DASH-022, ST-DASH-030 | not checked |
| `BT-alarm-list-shows` | `alarm-list` | GET /alarms の応答の $.items を alarm-list に表示する（2s ごと） | component | - | **none** | not checked |
| `BT-alarm-ack-button-sends` | `alarm-ack-button` | alarm-ack-button を押すと POST /alarms/ack を送る（本文: ids） | both | - | ST-DASH-060 | not checked |
| `BT-alarm-ack-button-stale` | `alarm-ack-button` | 通信が途絶えている（device.stale）とき alarm-ack-button は押せず、POST /alarms/ack を送らない | both | SAF-004 | **none** | not checked |
| `BT-alarm-ack-button-sending` | `alarm-ack-button` | ほかのコマンドの応答を待つ間（画面の状態 sending）は alarm-ack-button を押せず、POST /alarms/ack を送らない | component | - | **none** | not checked |
| `BT-alarm-ack-button-error-busy` | `alarm-ack-button` | POST /alarms/ack が busy（503） で断られたら message.busy を出す、画面を ready にする | component | - | **none** | not checked |
