# 07. レビューのチェックリストと困ったとき

[← 手順書の目次へ](README.ja.md)

ゲートで人が確かめることを、印刷して使える形にまとめます。⚙ は機械が確かめること（コマンドやセンサーの結果を見るだけ）、
👁 は人が意味を確かめることです。各項目の背景は [03. 工程別の手順](03-workflow.ja.md) の該当する工程にあります。

---

## 1. ゲートごとのチェックリスト

### P1 既存コード解析（`reverse-engineering` の承認）

- [ ] ⚙ `atlas-citations` と `atlas-coverage` の指摘が 0（`atlas-graph check` で graphify の数え直しと食い違いが無い）
- [ ] 👁 流用カタログに、HTTP の包み（API クライアント・インターセプタ・エラーの型）・ポーリング・確認ダイアログ・エラー表示・ルーティング・メニューが、`path:line` 付きで載っている
- [ ] 👁 「無い」と書かれた部品が本当に無い（同じ役目の別名の部品を見落としていない）
- [ ] 👁 Reuse / Append-only の境界の候補に同意できる（承認すると P7 の Change Impact Map の元になる）
- [ ] 👁 `UNKNOWN` に答えた。答えられないものは、決める人と期限を書いた

### P2 入力の準備完了（Gate 0）

- [ ] ⚙ `aidlc angular-openapi-check docs/device-gui/api/<device>-api.openapi.yaml` がエラー 0（たたき台の `x-review` が残っていない）
- [ ] ⚙ `aidlc angular-device-check docs/device-gui/device/device-model.yaml` がエラー 0
- [ ] ⚙ `aidlc angular-cases` でケースを変換でき、`--cases` を付けた `angular-device-check` で全 `SAF-*` にケースがある
- [ ] 👁 要件のすべての安全制約が装置モデルの `SAF-*` になっている（要件には `SAF-*` の参照だけ）
- [ ] 👁 装置担当が装置モデルの値（状態・`allowedIn`・遷移・`timing`・エラー表）を実機・取扱説明書と照らした
- [ ] 👁 **安全の責任者が `safety` を承認した**（名前と日付を `docs/device-gui/README.md` に）
- [ ] 👁 デザインのすべての操作・表示・ダイアログ・バナーに `data-ui-id` があり、文言が本番のもの
- [ ] 👁 OpenAPI のエラー（ステータスと `code`）と設定値の範囲が、装置の実際と合う
- [ ] 👁 OpenAPI をたたき台から作ったときは、`openapi-review.md` の全項目に装置担当が答え、答えが文書に反映されている（AI が自分で答えて印を消していない。git の差分で確かめる）
- [ ] 👁 受け入れケースはテスト担当が確定した（AI の下書きのままではない）
- [ ] ⚙ `aidlc angular-ui-ids docs/device-gui/design/<screen>.html` がエラー 0（押せる要素に ID か `data-ui-ignore`）。記録 `design/<screen>.ui-ids.yaml` がある
- [ ] ⚙ `aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage` がエラー 0（双方向の網羅。`x-review` が残っていない）
- [ ] ⚙ `aidlc angular-device-check <model> --bindings docs/device-gui/bindings/<screen>.ui-bindings.yaml` がエラー 0
- [ ] 👁 対応表をたたき台から作ったときは、`bindings-review.md` の全項目に担当が答え、答えが表に反映されている（AI が自分で答えて印を消していない）
- [ ] 👁 **安全の責任者が `binding-matrix.md` で、確認ダイアログ・状態条件・非常停止の扱いを確かめた**
- [ ] 👁 `data-ui-ignore` を付けた要素が、本当に画面の一部でない（理由に同意できる）
- [ ] ⚙ `DEVICE_GUI_SPECS= bash docs/device-gui/ci/device-gui-checks.sh` がエラー 0
- [ ] 👁 `project.md` に版・コマンド・流用する部品・禁止事項・判断 D-01〜D-05 がある

### P3 要件・P4 契約

- [ ] 👁 `requirements.md` に、I-01 のすべての FR・AC・NFR と、すべての `SAF-*` の参照がある。AI が足した要件が無い
- [ ] 👁 `contract-summary.md` が OpenAPI ファイルを参照し、写し直していない
- [ ] 👁 非同期のコマンド（202 で受け付け、完了は状態で見る）の扱いが、装置モデルの `expect` と合う

### P5 機能設計（最も重要）

- [ ] ⚙ `angular-bindings-check` と `angular-device-check --bindings` がエラー 0。警告は直したか、`Assumptions` に理由がある
- [ ] ⚙ `frontend-components.md` の `## UI Bindings` が I-10 の対応表を `bindingsFile:` で指している（表を写していない）。`git diff` で対応表が AI に変えられていない
- [ ] 👁 各コマンドの `enabledWhen` が `allowedIn` と安全制約の意味どおり（形だけ `device.state` を読んでいない）
- [ ] 👁 非常停止に `enabledWhen`・`confirm`・`transition: sending` が無い
- [ ] 👁 確認必須のコマンドは、ダイアログの「実行」（`confirms`）からだけ送られ、「キャンセル」（`cancels`）はコマンドを送らない（キャンセルを装置側に伝える仕様なら、装置モデルの `onCancel` の通知だけを送る）
- [ ] 👁 非常停止以外の全コマンドに `!device.stale` と `state == 'ready'`（送信中でない）が入っている
- [ ] 👁 エラー種別ごとの行き先と文言が、装置モデルのエラー表・Messages と一字一句同じ
- [ ] 👁 ポーリングの周期と途絶の判定時間が `timing` と同じ
- [ ] 👁 `safety-matrix.md` で、すべての `SAF-*` に画面要素とケースがある（`stale` のように画面全体に効くものは表では `-` になる。全コマンドの `enabledWhen` に入っていることを UI Bindings で確かめる）
- [ ] 👁 `Assumptions` の解釈に同意できる。安全に関わる食い違いが `Assumptions` で済まされていない（質問になっている）

### P6 テストファースト

- [ ] ⚙ `angular-device-check --record` がエラー 0、`angular-test-integrity` の指摘 0
- [ ] 👁 1 ケース 1 テスト、タイトルが `[<ケース ID>]`、要素は `[data-ui-id]` だけで選んでいる
- [ ] 👁 期待値がケースのとおり（`toHaveText` を `toContainText` に緩めていない、確かめを消していない）
- [ ] 👁 「送信されない」が、要求の記録に無いことで確かめられている
- [ ] 👁 時間は `page.clock` で進めている（`waitForTimeout` が無い）
- [ ] 👁 全件が「要素が無い」で失敗している（テスト自身の誤りで落ちていない）
- [ ] 👁 `binding-tests.md`（`aidlc angular-binding-tests`）で、受け入れケースが覆わない安全の観点を見た。E2E にする観点は 1 観点 1 テスト・題名が `BT-…`

### P7 コード生成

計画ゲート:

- [ ] 👁 Change Impact Map の Reuse に、編集の予定が無い
- [ ] 👁 Append-only は追記だけ（ルート 1 行、モジュール登録、メニュー 1 項目など）
- [ ] 👁 新しいファイルが、既存の構成の規約（フォルダ・命名・モジュールの切り方）に沿う
- [ ] 👁 版を上げる変更（`package.json`・`angular.json`・`tsconfig`）が無い

実装ゲート:

- [ ] ⚙ `ng build`・lint・`ng test`（カバレッジ 80/70/80/80）が緑。`angular-test-integrity` と `angular-ui-bindings`（Level 4）の指摘 0
- [ ] ⚙ `aidlc angular-boundary-check --base <P7 を始める前のコミット>` がエラー 0（Reuse のファイルの変更が無い。Append-only のファイルは追加行だけ。依存の定義の変更は警告）
- [ ] ⚙ 差分に `standalone:`・`inject(`・`signal(`・`@if (`・`input(`・`provideHttpClient` が無い
- [ ] ⚙ `aidlc angular-binding-tests … --specs src --specs <acceptance>` がエラー 0（安全の観点がすべてケースかスペックにある）。警告（もう無い観点を名乗るテスト）が 0
- [ ] ⚙ `bash docs/device-gui/ci/device-gui-checks.sh` がエラー 0
- [ ] 👁 skill `device-gui-review`（別のコンテキスト）の重大・高の指摘が 0、または片付いた
- [ ] 👁 下の「安全に関わるコードの読み方」を通した

### P8 受け入れ

- [ ] ⚙ `angular-acceptance-gate` の指摘 0（全ケースに合格テスト、skip 0、未知の ID 0、ケースのハッシュ不変）
- [ ] ⚙ `angular-device-check <model> --record <record> --matrix safety-matrix.md` がエラー 0
- [ ] 👁 `safety-matrix.md` の全 `SAF-*` に passed のケースがある
- [ ] 👁 3 ラウンドで止まった失敗の扱いを決めた（仕様の曖昧さなら P2 へ、環境なら環境を直す。期待値は変えない）

### P9 実機確認とリリース

- [ ] 👁 シミュレータで通しの操作を確かめた（シミュレータの挙動に合わせて GUI を直していない）
- [ ] 👁 実機で全 `SAF-*` を確かめ、`hil-check.md` に結果・確認者・日付がある（AI が埋めていない）
- [ ] 👁 非常停止が、どの画面状態（送信中・確認ダイアログ表示中・通信途絶中）でも即座に効いた
- [ ] 👁 リリースの判断をした人が PR をマージした

---

## 2. 安全に関わるコードの読み方（P7・P8 のレビュー）

差分を読むときは、**コマンドの送り口から逆にたどります**。画面のボタンから順に読むと、別の経路（キーボード、ダイアログ、購読の連鎖）を見落とします。

1. API サービスで、装置を変える要求（POST・PUT・PATCH・DELETE）を送る関数を全部挙げる。
2. その関数の呼び出し元を全部たどる（`grep` で関数名）。呼び出し元が画面のボタン 1 か所と、確認ダイアログの「実行」だけであることを確かめる。
3. ボタンの `[disabled]` が、`vm$` の 1 つの真偽値（`canStart` など）だけを読んでいることを確かめる。その真偽値が UI Bindings の `enabledWhen` と同じ式であることを確かめる。
4. 送信の流れが `exhaustMap`（送信中は次を受け付けない）であること、`retry` が付いていないことを確かめる。
5. 非常停止は逆に、`disabled`・`*ngIf`・確認・`exhaustMap` のどれも通らないことを確かめる。送信中の他のコマンドの完了を待っていないことを確かめる。
6. エラーの扱いで、409 を `code` で分けていること（インターロックと状態の競合）、文言が Messages の定数から来ていることを確かめる。
7. ポーリングとコマンドの購読が、画面を離れたら止まること（`takeUntil` と `ngOnDestroy`）を確かめる。

---

## 3. 困ったとき

### OpenAPI の検査（`angular-openapi-check`）

| エラー・警告の例 | 意味 | 直す人・場所 |
| --- | --- | --- |
| `still marked for review (x-review) [safety]: …` | たたき台に、人が決めることが残っている | 装置担当が `openapi-review.md` に答え、AI が反映して印を消す |
| `no operationId: …` / `"…" is already the operationId of …` | 操作に名前が無い・重複している | OpenAPI。名前は「動詞 + 対象」 |
| （警告）`a command with no error response: …` | 装置を変える操作に、断られたときの応答が無い | 本当に断られないなら理由を `description` に書いて警告を受け入れる（例: 非常停止）。分からなければ `x-review` |
| （警告）``no `code` in the error body: …`` | 同じステータスの断られ方を画面で見分けられない | エラー本文に `code` を足す |
| （警告）`the number … has no minimum and maximum: …` | 設定値の範囲が無い | 範囲を足す。分からなければ `x-review` |

### デザインの ID（`angular-ui-ids`）と対応表（`angular-bindings-check`）

| エラーの例 | 意味 | 直す人・場所 |
| --- | --- | --- |
| `#38 <button class="btn"> "運転開始" can be pressed or typed into but has no data-ui-id` | 押せる要素に ID が無い | AI が名前の案を出し、人が承認して `--assign 38=<ui-id> --write`。画面の一部でなければ `--ignore 38=<理由>` |
| `start-button: more than one element matches equally well, nothing attached: …` | 付け直しで、同じくらい合う要素が 2 つ以上ある | 候補の番号から人が選び、`--assign <番号>=start-button` |
| `dashboard-page: no element of the new HTML matches it` | 記録した要素が新しい HTML に見つからない | デザイナーに消したのかを聞く。残っているなら `--assign`、消えたなら対応表の持ち主に伝える |
| `data-ui-id="x" is on more than one element` | 同じ ID が 2 か所（一覧の 2 行目以降など） | 2 行目以降の ID を外すようデザイナーに頼む |
| `still marked for review (x-review) [safety]: …` | 対応表のたたき台に、人が決めることが残っている | 担当が `bindings-review.md` に答え、AI が反映して印を消す |
| `operationId "listAlarms" (GET /alarms) is called by no screen element; …` | どの要素からも呼ばれない操作がある（`--coverage`） | 画面に要るなら対応表に、要らないなら `unbound: { listAlarms: "<理由>" }` |
| `a button with no "on" event: …` / `input with no "bind" and no "on" event: …` | 押せる要素に対応が無い | 対応表に `on`（呼ぶ操作・確認・キャンセル・画面の状態）か `bind` を書く |
| `… can be pressed or typed into; bind it under elements instead of listing it in static` | 押せる要素を `static` に入れている | `elements` に移して対応を書く |
| `x-review belongs on a screen or an element, not among their ids` | 印を `screens:`・`elements:` の直下に置いた | 印を、その画面・要素の中へ移す |
| `bindingsFile … not found` / `a block with bindingsFile holds nothing else` | `frontend-components.md` の指し先が無い・表を一部だけ写した | パスを直す。表は対応表ファイルだけに書く |

### テストの観点（`angular-binding-tests`）

| エラー・警告の例 | 意味 | 直す人・場所 |
| --- | --- | --- |
| `SAF-001: no acceptance case or spec covers "装置状態が running のとき start-button は押せず…"; add a test titled "BT-start-button-not-in-running ..."` | 安全の観点を確かめるテストが無い | 単体テストか E2E に、題名がその ID から始まるテストを足す（受け入れケースを AI が足すのではない） |
| （警告）`BT-… is not a perspective of the binding table any more` | 対応表が変わり、テストがもう無い観点を名乗っている | テストを今の観点に合わせるか消す（対応表の変更が正しいかも確かめる） |
| `the device model has N error(s); run aidlc angular-device-check first` | 装置モデルが壊れていて観点を作れない | 装置モデルを先に直す |

### 装置モデルの検査（`angular-device-check`）のエラー

| エラーの例 | 意味 | 直す人・場所 |
| --- | --- | --- |
| `not filled in yet (template placeholder or UNKNOWN): …` | 雛形の `<...>` か、AI が残した `UNKNOWN` がある | 装置担当が装置モデルを埋める |
| `the contract is still a draft here (x-review): …` | 装置モデルの `apiSpecs` の OpenAPI に `x-review` が残っている | 上の「OpenAPI の検査」と同じ |
| `operationId "startRun" is not in the contract` | 装置モデルのコマンドが OpenAPI に無い | 装置モデルか OpenAPI のどちらが正しいかを人が決める |
| ``an emergency command is allowed in every state (`any`)`` | 非常停止に状態の制限がある | 装置モデル。非常停止は `allowedIn: any` |
| `... is allowed only in idle; gate the element with enabledWhen on device.state` | 画面の要素に状態のガードが無い | UI Bindings の `enabledWhen` |
| `... enabledWhen must test device.state positively ...` | ガードが装置状態を肯定形で確かめていない（`true`、`!=`、`device.isIdle` のような別の項目、`|| …` で抜け道がある） | `device.state == 'idle'` か `['a','b'].includes(device.state)` を `&&` でつなぐ |
| `enabledWhen lets startRun be sent in 'running', ...` | ガードが `allowedIn` に無い状態を許している | UI Bindings の `enabledWhen`（装置モデルが正しいかも人が確かめる） |
| `... must not be sent while the device state is stale; add !device.stale && ...` | 通信途絶（`stale` の安全制約）のガードが無い | 非常停止以外の全コマンドの `enabledWhen` |
| `... must not be sent while another command is in flight ...` / `must move the screen to sending` | 送信中の操作禁止（`lockout`）のガードか `transition: sending` が無い | UI Bindings |
| `... is the emergency command; its element is never disabled` / `is always shown` / `does not wait in a screen state` | 非常停止に `enabledWhen`・`visibleWhen`・`transition` がある | UI Bindings から外す |
| `... is a device command; it is sent only when the person presses an element ...` | コマンドを `press` 以外（`onEnter`・長押し・データの取得元）から送っている | UI Bindings。画面を開いただけで装置が動く経路を作らない |
| `... is the emergency command; it is never behind a confirmation` | 非常停止に確認が付いている | UI Bindings から `confirm` を外す |
| `no element of screen dashboard has on.press.confirms: <要素>` | 確認ダイアログの「実行」が元の要素を指していない | UI Bindings のダイアログのボタン |
| `... answers a confirmation, which is answered by pressing (on.press), not on change` | 確認の答え（`confirms` / `cancels`）が `press` 以外のイベントに付いている | UI Bindings のダイアログのボタン（`on.press` に移す） |
| `the cancel answer of stop-button sends stopRun itself` | 確認ダイアログの「キャンセル」が、確認したコマンドそのものを送る | UI Bindings の「キャンセル」から `call` を外す |
| `the cancel answer of stop-button calls X; a cancel sends nothing unless the device model names the notice` | 「キャンセル」が API を呼ぶが、装置モデルにキャンセルの通知が宣言されていない | 通知が仕様なら装置モデルのコマンドに `onCancel: X`（装置を動かさない操作）、仕様でなければ `call` を外す |
| `the device model says the cancel of stopRun is reported with X; add call: X` / `... but the device model reports this cancel with X` | 装置モデルの `onCancel` と「キャンセル」の `call` が合わない | UI Bindings の「キャンセル」の `call` を `onCancel` に合わせる |
| `onCancel belongs to a command with confirm: required` / `the cancel notice cannot be the command itself` / `X is a device command; a cancel answer must not move the device` | `onCancel` の宣言が誤り | 装置担当が装置モデルを直す |
| `duplicate operationId "startRun" (also in ...)` | `apiSpecs` の 2 つの OpenAPI に同じ `operationId` がある（後の方で黙って上書きされていた） | API 担当がどちらかの名前を変える |
| `no acceptance case verifies SAF-003` | 安全制約を確かめるケースが無い | テスト担当がケースを足す（AI は足さない） |
| `cases.<ID>.expectedApi: "setpont" is not a property of the putSetpoint request body` | ケースの期待する送信本文に、OpenAPI の要求スキーマに無い項目がある | テスト担当がケースを直す（AI は直さない） |
| （警告）`cases.<ID>.expectedApi: ... is no operation of the contract` / `cases.<ID>.mockApi: ...` | ケースのパスが OpenAPI に無い。`servers` のベースパス（`/api/v1`）込みで完全一致を見る | ケースか OpenAPI のパス |
| （警告）`cases.<ID>.mockApi: startRun declares no 418 response` | ケースのモック応答の状態コードが OpenAPI に宣言されていない | OpenAPI に応答を足すか、ケースを直すかを人が決める |
| ``no screen element calls it; bind it, or mark it `ui: none` and say why`` | 画面から呼ばれないコマンドがある | 画面に要るなら対応表に、要らないなら装置モデルに `ui: none` と理由 |
| `the UI Bindings are still a draft here (x-review): …` | 渡した対応表に `x-review` が残っている | 上の「対応表」と同じ |
| （警告）`... changes the device but is not a command of the model` | OpenAPI にある装置を変える操作が、装置モデルに無い | 装置担当が装置モデルに足すか、対象外と決める |

### 環境

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| `ng build` が `ERR_OSSL_EVP_UNSUPPORTED` | アプリ用でない Node（17 以上）で動かした | アプリ用 Node（14）に切り替える。`NODE_OPTIONS` で回避しない |
| `aidlc` の検査が動かない、`bun` が無い | 道具用 Node・Bun が入っていない | [01. 環境と準備 §1](01-environment.ja.md#prerequisites) |
| Angular CLI MCP がつながらない | Angular 12 の CLI には MCP サーバーが無い | [01 §5](01-environment.ja.md#angular-cli-mcp-bridge) のブリッジ方式。使えなくても `aidlc angular-env` で代わりになる |
| MCP の `get_best_practices` が standalone や signals を勧める | 現行版のガイドを返す | Angular 12 では `list_projects` 以外を使わない（[04 §6](04-angular12.ja.md#angular-cli-mcp-on-angular-12)） |
| graphify の数え直しが合わない | 解析の時点のコミットが違う・除外の設定が違う | `atlas-graph build` をやり直す。除外は codekb に理由付きで書く |
| Playwright が `ng serve` を起動できない | `APP_NODE` が未設定 | [04 §5](04-angular12.ja.md#acceptance-e2e-on-another-node) |

### AI の振る舞い

| 症状 | 対処 |
| --- | --- |
| AI が装置モデル・デザイン・OpenAPI・ケースを直そうとする | 止めて、依頼文の「入力は人が決めたもの」を読ませ直す。直す必要があるなら人が直し、P2 から流し直す |
| AI が `standalone: true`・`inject()`・`@if` を書く | `aidlc angular-env` の結果と skill `device-gui-angular12-impl` を読ませ直す。差分の目印で差し戻す |
| AI がテストの期待値を緩めて緑にした | 不合格。`angular-test-integrity` が検知する。変更を戻させ、失敗の分類（B/D/A/R/T/E）からやり直させる |
| 同じケースが 3 ラウンド直らない | 依頼文 `R-escalation.md` で状況を整理させ、人が判断する（多くは仕様の曖昧さ。P2 に戻る） |
| AI が分からない値を推測で埋めた | `Assumptions` か質問に出させる。安全に関わるものは必ず質問にさせる |
| 長い作業で前提を忘れる | 工程ごとに新しいセッションで、その工程の依頼文から始める。決まりは `project.md` に書いておく（毎回読み込まれる） |

---

**次のステップ**: [kit/](kit/README.ja.md) を対象リポジトリに入れて、[P0](03-workflow.ja.md#p0-prepare) から始めます。
