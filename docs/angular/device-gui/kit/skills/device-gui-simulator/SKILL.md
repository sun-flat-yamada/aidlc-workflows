---
name: device-gui-simulator
description: Use when a device-control GUI needs a local device simulator for manual checks, demos and hardware-in-the-loop preparation, to build a dependency-free Node HTTP server under tools/device-sim that follows device-model.yaml (states, allowed commands, transitions, interlocks, error table, timing) and the OpenAPI, reachable from ng serve through proxy.conf.json, plus a hardware check sheet derived from the model.
---

# device-gui-simulator: 装置モデルどおりに動くシミュレータを作る

## いつ使うか

- 判断 D-04 でシミュレータを置くと決めたとき（工程 P6〜P7）。
- 工程 P9 の前に、実機確認の手順書と記録表を作るとき。

E2E はケースごとの差し替え（skill `device-gui-e2e`）を使い、シミュレータには頼りません。シミュレータは**人が手で触る**ためのものです。

## 作るもの

```text
tools/device-sim/
├── README.md        起動の仕方、シナリオの切り替え、できないこと
├── server.mjs       Node の標準ライブラリ（http）だけ。依存を足さない
└── scenarios/*.json 初期状態と、時刻で起こすイベント（扉を開ける・異常・復帰）
proxy.conf.device-sim.json   ng serve --proxy-config 用（/api → http://localhost:<port>）
```

アプリの `package.json` は変えない（起動は `node tools/device-sim/server.mjs --scenario <name>`）。Node の標準ライブラリだけなので、アプリ用 Node でも道具用 Node でも動く。

## 振る舞い（装置モデルから決める。モデルに無いことは作らない）

1. 状態は `state.values` の 1 つ。`GET <state.source>` で OpenAPI の形の応答を返す。
2. コマンドを受けたら:
   - `allowedIn` に無い状態なら、エラー表の `state-conflict` の種類（例 409 `STATE_CONFLICT`）。
   - インターロックの条件（例 扉が開）が満たされないなら、エラー表の `interlock`（例 409 `INTERLOCK_DOOR_OPEN`）。
   - 受け付けたら OpenAPI の受付の応答（例 202）を返し、`transitions` に従って状態を進める。`expect.within` の範囲で、`event:` の遷移を時間で起こす。
   - `priority: emergency` は、どの状態でも受け付けて即座に遷移する。
3. 範囲外の値はエラー表の `validation`（例 400 と `fieldErrors`）。
4. シナリオで、処理中（`busy` = 503 を一定時間返す）、応答の遅延、通信断（接続を閉じる）を起こせる。
5. 起動時に、装置モデルと OpenAPI のどの規則を実装したかを一覧で出す。

## 実機確認の記録表（P9）

装置モデルから `docs/device-gui/hil-check.md` を作る。人が実機で確かめ、結果と署名を書く表です。

| # | SAF / 遷移 | 確かめること | 操作 | 期待 | 結果 | 確認者・日付 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | SAF-001 | 扉が開いていると運転開始を押せない | 扉を開ける | 「運転開始」が無効。操作パネルからも開始しない |  |  |

すべての `SAF-*`、すべてのコマンドの `allowedIn` の代表、`timing` の値（周期・途絶の判定時間）を行にする。

## 守ること

- 装置モデルと OpenAPI に無い振る舞いを足さない。分からない挙動は README の「できないこと」に書く。
- シミュレータの挙動に合わせて GUI を作らない（正本は装置モデル）。
- 実機確認の結果欄を AI が埋めない。
