# 実例: 装置ダッシュボード

[← 手順書の目次へ](../README.ja.md)

架空の加工装置（加熱を伴う処理ユニット）の運転ダッシュボードを題材にした、**人が用意するインプット一式**と、**機能設計（P5）の成果物の見本**です。
4 つの検査（`angular-cases`・`angular-bindings-check`・`angular-device-check`・`angular-binding-tests`）がエラーも警告も 0 件で通ります。
自分たちのインプットを書くときの見本と、検査が何を見るかを試す材料に使ってください。

この実例は `plugins/angular/tests/plugin.test.ts` のテストの材料でもあり、食い違うとテストが落ちます。直すときはテストも通してください。

---

## 中身

```text
example/
├── design-handoff/dashboard.html           デザイナーが差し替えた新しい版の見本（data-ui-id が無い。ヘルプのリンクが増え、並びと文言が変わった）
├── docs/device-gui/                        対象リポジトリの docs/device-gui/ と同じ並び（人が用意するもの）
│   ├── requirements/REQ-DASH-dashboard.md  I-01 要件（FR・AC・NFR。安全制約は SAF-* の参照だけ）
│   ├── design/dashboard.html・.css         I-02 デザイン（data-ui-id は aidlc angular-ui-ids で付けたもの）
│   ├── design/dashboard.ui-ids.yaml        data-ui-id の記録（道具が書く。デザイナーが HTML を差し替えたら、これから付け直す）
│   ├── api/device-api.openapi.yaml         I-03 OpenAPI（確定版。9 操作、エラーのステータスと code、範囲）
│   ├── api/sources/                        OpenAPI のたたき台の元データ（装置担当のコマンド一覧メモ、既存の Angular サービスの抜粋）
│   ├── api/examples/*.json                 I-07 実機の応答サンプル（3 件）
│   ├── device/device-model.yaml            I-04 装置モデル（7 状態、7 コマンド、SAF-001〜006、エラー表、timing）
│   ├── bindings/dashboard.ui-bindings.yaml I-10 画面と API の対応表（確定版。要素 → operationId・表示項目・押せる状態・確認）
│   └── tests/acceptance-cases.md           I-06 受け入れケース（16 件。ST-DASH-001〜060）
└── expected-outputs/
    ├── openapi-draft.yaml                  P2 の 2-3b の見本: sources/・examples/・デザインから作った OpenAPI のたたき台（x-review 10 件）
    ├── ui-bindings-draft.yaml              P2 の 2-7b の見本: 対応表のたたき台（x-review 5 件、安全に関わる 1 件）
    ├── frontend-components.md              P5 の成果物の見本（部品、式の語彙、Messages、Assumptions。UI Bindings は bindingsFile: で I-10 を指す）
    └── binding-tests.md                    P6 の見本: 対応表から作ったテストの観点（75 件、安全に関わる 52 件、ケースで確かめる 24 件）
```

I-05（画面・操作環境の制約）・I-07（実機の応答サンプル）・I-08（`project.md`）・I-09（装置の知識）は、プロジェクトごとに大きく違うため実例に入れていません。
雛形は [kit/templates](../kit/templates/README.md) にあります。

## 装置と画面のあらまし

| 項目 | 内容 |
| --- | --- |
| 装置の状態 | `idle`（待機）・`preparing`（準備中）・`running`（運転中）・`paused`（一時停止）・`stopping`（停止中）・`fault`（異常）・`maintenance`（保守） |
| 状態の読み方 | `GET /api/v1/device/status` を 1 秒ごと。3 秒読めなければ通信途絶 |
| コマンド | 運転開始・一時停止・再開・停止・非常停止・設定温度の変更・警報の確認（ほかに状態と警報の取得） |
| 安全制約 | SAF-001 扉のインターロック、SAF-002 開始と停止の確認、SAF-003 非常停止、SAF-004 通信途絶、SAF-005 送信中の操作禁止、SAF-006 設定温度の範囲 |

## 検査を動かす

対象リポジトリでは `aidlc angular-…` で動かします。この fork の中で試すときは、ツールを直接 `bun` で動かします。

```bash
cd docs/angular/device-gui/example
T=$(mktemp -d)
TOOLS=../../../../plugins/angular/tools

# 受け入れケースを JSON に変換する（P6。対象リポジトリでは aidlc angular-cases）
bun $TOOLS/angular-cases.ts docs/device-gui/tests/acceptance-cases.md --out "$T"

# 対応表（I-10）を、デザイン・OpenAPI と突き合わせ、全画面で網羅を確かめる（P2・P5。aidlc angular-bindings-check）
bun $TOOLS/angular-bindings-check.ts docs/device-gui/bindings/*.ui-bindings.yaml --coverage
# frontend-components.md の bindingsFile: から同じ表を読む（P5）
bun $TOOLS/angular-bindings-check.ts expected-outputs/frontend-components.md --matrix "$T/binding-matrix.md"

# 装置モデルを、OpenAPI・UI Bindings・ケースと突き合わせる（P2・P5・P6・P8。aidlc angular-device-check）
bun $TOOLS/angular-device-check.ts docs/device-gui/device/device-model.yaml \
  --bindings expected-outputs/frontend-components.md \
  --cases "$T/angular-acceptance-cases.json" \
  --matrix "$T/safety-matrix.md"

# 対応表からテストの観点を作り、ケースと突き合わせる（P6。aidlc angular-binding-tests）
bun $TOOLS/angular-binding-tests.ts docs/device-gui/bindings/dashboard.ui-bindings.yaml \
  --model docs/device-gui/device/device-model.yaml --cases "$T/angular-acceptance-cases.json" --out "$T"
```

期待する出力は、それぞれ `16 case(s)`、`0 error(s), 0 warning(s)`（2 回）、`0 error(s), 0 warning(s)`、`75 perspective(s) (52 behind a safety rule), 24 covered` と `0 error(s), 0 warning(s)` です。`safety-matrix.md` には、各 `SAF-*` が
どのコマンド・画面要素・ケースにつながるかが表で出ます。

## OpenAPI のたたき台から確定版まで

`api/sources/` のメモと既存のサービス、`api/examples/` の応答、デザインだけから AI が作ったたたき台が `expected-outputs/openapi-draft.yaml` です。
元データに無いこと（状態の一覧、`code` の値、非常停止の断られ方、受付の応答の形、処理中の 503 など）は推測で埋めず、10 か所に `x-review` が付いています。

```bash
bun $TOOLS/angular-openapi-check.ts expected-outputs/openapi-draft.yaml --review "$T/openapi-review.md"   # 10 error(s)（x-review の数）
bun $TOOLS/angular-openapi-check.ts docs/device-gui/api/device-api.openapi.yaml                          # 0 error(s), 1 warning(s)
```

`openapi-review.md` には、安全に関わる 4 件が先頭に並びます。装置担当がそれに答えて直した結果が、確定版の `device-api.openapi.yaml` です。
確定版に残る警告 1 件（非常停止にエラー応答が無い）は、「非常停止はどの状態でも受け付け、断らない」という装置担当の答えなので、受け入れています。

## data-ui-id を付け直す（デザイナーが HTML を差し替えたとき）

`design-handoff/dashboard.html` は、デザイナーが差し替えた新しい版の見本です。ID が無く、ヘルプへのリンクが増え、警報の一覧がコマンドの上に移り、文言も一部変わっています。
記録 `dashboard.ui-ids.yaml` から付け直す案を見ます（書き込みません）。

```bash
cp design-handoff/dashboard.html "$T/dashboard.html"
bun $TOOLS/angular-ui-ids.ts "$T/dashboard.html" --apply docs/device-gui/design/dashboard.ui-ids.yaml
# 23 個の ID を付け直す案と、エラー 3 件:
#   alarm-ack-button の候補 #36 は文言が「すべて確認」から「警報をすべて確認」に変わった（同じボタンか新しいボタンかは人が決める）
#   #36 と #12（ヘルプのリンク）に ID が無い
bun $TOOLS/angular-ui-ids.ts "$T/dashboard.html" --apply docs/device-gui/design/dashboard.ui-ids.yaml \
  --assign 36=alarm-ack-button --ignore 12=画面の外へのリンク
# 0 error(s)。人が承認したら --write --record docs/device-gui/design/dashboard.ui-ids.yaml を足して書き込む
```

## 対応表のたたき台から確定版まで

`expected-outputs/ui-bindings-draft.yaml` は、デザイン・OpenAPI・装置モデル・要件から AI が作った対応表のたたき台です。
各要素の根拠が `x-draft-source` に、資料に無いこと（読み込みに失敗したときの表示、CSS に無い状態の色、非常停止の後の文言など）が 5 か所の `x-review` にあります。

```bash
bun $TOOLS/angular-bindings-check.ts expected-outputs/ui-bindings-draft.yaml --review "$T/bindings-review.md"   # 5 error(s)（x-review の数）
```

`bindings-review.md` には、安全に関わる 1 件（非常停止）が先頭に並びます。担当者が答えて直した結果が、確定版の `docs/device-gui/bindings/dashboard.ui-bindings.yaml` です。

## 試しに壊してみる

検査が何を見るかは、実例を一か所ずつ壊すと分かります（元に戻すのを忘れずに）。

| 壊し方 | 出るエラー |
| --- | --- |
| 装置モデルの `emergencyStop` に `confirm: required` | `an emergency command is never behind a confirmation` |
| UI Bindings の `start-button` から `enabledWhen` を消す | `startRun is allowed only in idle; gate the element with enabledWhen on device.state` |
| UI Bindings の `start-confirm-ok` から `confirms: start-button` を消す | `no element of screen dashboard has on.press.confirms: start-button` |
| 受け入れケースの ST-DASH-030・031 の要求 ID から `SAF-003` を消す | `no acceptance case verifies SAF-003` |
| 装置モデルの `startRun.allowedIn` に存在しない状態を足す | `"…" is not a device state` |
| 装置モデルの `apiSpecs` をたたき台 `expected-outputs/openapi-draft.yaml` に向ける | `the contract is still a draft here (x-review): …` |
| 対応表の `alarm-list` の `source.call` を `getDeviceStatus` に変えて `--coverage` | `operationId "listAlarms" (GET /alarms) is called by no screen element; bind it, or list it under unbound: with the reason` |
| 対応表の `start-button` から `on` を消す | `a button with no "on" event: bind what pressing it does …` |
| デザインの `start-button` の `data-ui-id` を消す | `no data-ui-id="start-button" in …` と、`#24 <button …> "運転開始" can be pressed or typed into but has no data-ui-id …` |

## 読みどころ

- **装置モデル → UI Bindings の写し方**: `startRun` の `allowedIn: [idle]`・`confirm: required`・`safety: [SAF-001, SAF-002, SAF-005]` が、
  `start-button` の `enabledWhen`（`!device.stale && device.state == 'idle' && device.doorClosed && state == 'ready'`）、
  `confirm: { dialog: start-confirm, … }`、`transition: sending` と、ダイアログのボタン `start-confirm-ok`（`confirms`）・`start-confirm-cancel`（`cancels`）にどう写っているか。
- **非常停止**: `estop-button` には `enabledWhen`・`confirm`・`transition` が無い。
- **対応表の置き場所**: 対応は `docs/device-gui/bindings/dashboard.ui-bindings.yaml` だけに書き、`frontend-components.md` は `bindingsFile:` で指すだけ（同じ表を 2 か所に書かない）。
- **繰り返し要素**: 警報の一覧は、代表の行にだけ `data-ui-id` を付けている（同じ ID が複数あるとエラーになるため）。
- **受け入れケース**: 安全制約の ID は、項目ごとの `- 要求ID:` に書く（観点に書くと、その観点の全項目が安全制約を確かめたことになってしまう）。
  「送信されない」は `期待結果` に `<METHOD> <path> は送信されない` と書く。
- **Assumptions**: 入力同士の食い違いを AI がどう扱ったか（埋めずに書き出す）の見本。
