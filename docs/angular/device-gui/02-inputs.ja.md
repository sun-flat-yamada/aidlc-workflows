# 02. インプットの定義と配置

[← 01. 環境と準備](01-environment.ja.md) | [次: 03. 工程別の手順 →](03-workflow.ja.md)

AI が確実なコードとテストを書けるかどうかは、インプットで決まります。この章は、**人が用意・定義するもの**の対象・形式・置き場所・書き方の規則と、
「AI に渡してよい状態（準備完了 = Definition of Ready, DoR）」の基準を定めます。一般的な書き方は [02. 入力物](../02-inputs.ja.md) が正本で、
ここでは装置制御 GUI に固有の部分を足します。実物は [example/](example/README.ja.md)、空の雛形は [kit/templates/](kit/templates/) にあります。

---

## 1. 置き場所の全体<a id="layout"></a>

```text
your-device-gui/                          ← 対象の Angular 12 リポジトリ
├── angular.json  package.json  src/        既存（AI は P7 で Change Impact Map の範囲だけ変える）
├── docs/device-gui/                        ★ 人が用意するインプット（kit/install.sh が雛形を置く）
│   ├── README.md                           入力の一覧・版・準備完了（DoR）の記録
│   ├── requirements/REQ-<画面>-<名前>.md    I-01 要件
│   ├── design/<screen>.html, <screen>.css   I-02 デザイン HTML/CSS（data-ui-id 付き）
│   ├── design/<screen>.ui-ids.yaml          data-ui-id の手がかりの記録（aidlc angular-ui-ids --record が書く。差し替えのときに付け直す）
│   ├── api/<device>-api.openapi.yaml        I-03 OpenAPI
│   ├── api/examples/*.json                  I-07 実機の応答サンプル（任意）
│   ├── api/sources/                         OpenAPI のたたき台の元データ（OpenAPI が無いとき。任意の形）
│   ├── api/openapi-review.md                たたき台で人が決めることの表（angular-openapi-check --review が書く）
│   ├── device/device-model.yaml             I-04 装置モデル（状態・コマンド・安全制約・エラー表・時間）
│   ├── device/panel-constraints.md          I-05 画面・操作環境の制約
│   ├── tests/acceptance-cases.md            I-06 受け入れケース（.md / .yaml / .json / .xlsx / .csv）
│   ├── bindings/<screen>.ui-bindings.yaml   I-10 画面と API の対応表（要素 × 操作 × 表示 × 押せる状態 × 確認）
│   ├── bindings/bindings-review.md          対応表のたたき台で人が決めることの表（angular-bindings-check --review が書く）
│   ├── ci/device-gui-checks.sh              すべての検査を順に走らせる（CI と手元。kit が置く）
│   ├── project-memory.md                    I-08 の下書き（P0 で aidlc/…/memory/project.md へ写す）
│   └── prompts/                             工程ごとの依頼文（kit が置く）
├── acceptance/                             受け入れ E2E（判断 D-03 = A のとき。P6 で AI が作る）
├── tools/device-sim/                       装置シミュレータ（判断 D-04 で置くとき。P6〜P7 で AI が作る）
├── .claude/skills/device-gui-*/            kit の skills（ホストにより .github/skills/ 等）
└── aidlc/                                  AI-DLC の記録（git 管理）
    └── spaces/<space>/
        ├── memory/project.md               ★ I-08 プロジェクト規約（人が書く）
        ├── knowledge/device/               ★ I-09 装置のドメイン知識（人が置く）
        └── intents/<intent>/               各工程の成果物（AI が書き、人がゲートで承認）
```

> パスは目安です。変えるときは `docs/device-gui/README.md` の一覧と、装置モデルの `apiSpecs`、対応表（UI Bindings）の `apiSpecs`・`design`、CI の雛形の `DEVICE_GUI_DIR` を合わせます（プロジェクト相対パス）。

---

## 2. インプットの一覧<a id="inputs-list"></a>

| ID | インプット | 形式 | 置き場所 | 書く人 | 必須 | 機械の検査 |
| --- | --- | --- | --- | --- | --- | --- |
| I-01 | 要件 | Markdown（ID 付きの表） | `docs/device-gui/requirements/` | 要件担当 | 必須 | UI Bindings の `requirements:` との突合（警告） |
| I-02 | デザイン HTML/CSS | 静的な HTML + CSS | `docs/device-gui/design/` | デザイナー（ui-id は AI の案を人が承認） | 必須 | `angular-bindings-check` Level 3（`data-ui-id` の過不足・重複） |
| I-03 | REST API 仕様 | OpenAPI 3.0 / 3.1（YAML / JSON） | `docs/device-gui/api/` | 装置ファームウェア・API 担当（無ければ元データから AI がたたき台を作り、担当が確定する） | 必須 | `angular-openapi-check`、`angular-bindings-check` Level 2、`angular-device-check` Level 2 |
| I-04 | 装置モデル | YAML（`device-model.yaml`） | `docs/device-gui/device/` | 装置担当 + 安全の責任者 | 必須 | `angular-device-check` Level 1〜4 |
| I-05 | 画面・操作環境の制約 | Markdown の表 | `docs/device-gui/device/` | 装置・ハードウェア担当 | 必須 | 人のレビュー（P5・P9） |
| I-06 | 受け入れケース（観点・条件・項目） | Markdown / YAML / JSON / xlsx / CSV | `docs/device-gui/tests/` | テスト担当（要件担当と合意） | 必須 | `angular-cases`（変換と警告）、`angular-device-check` Level 4、`angular-acceptance-gate` |
| I-07 | 実機の応答サンプル | JSON（1 応答 1 ファイル） | `docs/device-gui/api/examples/` | 装置担当（実機・試作機から採取） | 推奨 | P4 で OpenAPI と突き合わせる |
| I-08 | プロジェクト規約 | Markdown | `aidlc/spaces/<space>/memory/project.md` | 開発リーダー | 必須 | AI-DLC が全工程で読む |
| I-09 | 装置のドメイン知識 | Markdown（取扱説明書・用語集の抜粋） | `aidlc/spaces/<space>/knowledge/device/` | 装置担当 | 推奨 | AI-DLC が必要なときに読む |
| I-10 | 画面と API の対応表 | YAML（`<screen>.ui-bindings.yaml`。UI Bindings と同じ書式） | `docs/device-gui/bindings/` | 装置担当 + 要件担当（たたき台は AI。安全の責任者が確認ダイアログと状態条件を確かめる） | 必須（装置を変えるコマンドがある画面） | `angular-bindings-check`（`--coverage`）、`angular-device-check` Level 3、`angular-binding-tests` |

**AI が書いて人が承認するもの**（インプットではない）: P1 の codekb と流用カタログ、P3 の `requirements.md`、P4 の `contract-summary.md`、
P5 の `frontend-components.md`（`## UI Bindings` は I-10 を指すだけ）、P6 のテストの観点 `binding-tests.md`、P7 の Change Impact Map、P6〜P8 の E2E テスト。人はそれらを**ゲートで承認する**ことで確定させます。

### 情報の持ち主（食い違ったときに勝つもの）

| 情報 | 持ち主 | 安定した ID |
| --- | --- | --- |
| 何を作るか・なぜ | I-01 要件 | `FR-*`・`NFR-*`・`AC-*` |
| 見た目・文言・レイアウト | I-02 デザイン HTML/CSS | `data-ui-id` |
| 通信（パス・メソッド・型・ステータス） | I-03 OpenAPI | `operationId` |
| 装置の状態・どの状態で何を許すか・安全 | I-04 装置モデル | 装置状態名・`operationId`・`SAF-*` |
| 画面の振る舞い（どの要素が何を呼び、何を表示し、どの装置状態で押せ、確認が要るか。待ち・成功・失敗でどうなるか） | I-10 画面と API の対応表（P2 で確定） | `ui-id` × `operationId` |
| 合格の基準 | I-06 受け入れケース | テスト ID（`ST-*`） |

AI は食い違いを自分で埋めず、`Assumptions` に書くか質問します（`angular` プラグインの規約）。**安全に関わる食い違いは必ず質問**にさせます（skills に明記済み）。

---

## 3. I-01 要件

- **形式**: Markdown。1 画面（または 1 機能）1 ファイル。先頭に文書の版と、関係するインプットのパスの表を置く。
- **ID**: 機能要件 `FR-<領域>-<番号>`、非機能要件 `NFR-<領域>-<番号>`、受け入れ基準 `AC-<番号>-<枝番>`。ID は変えない（欠番にする）。
- **書くこと**: 目的、対象外、機能要件と受け入れ基準の表、非機能要件（応答時間・更新周期・画面サイズなど）、未確定事項（`UNKNOWN` と決める人・期限）。
- **書かないこと**: 安全制約の本文（I-04 の `safety` が正本。要件からは `SAF-*` を参照するだけ）、API の形（I-03）、画面の見た目（I-02）。
- **雛形**: [kit/templates/requirements/REQ-TEMPLATE.md](kit/templates/requirements/REQ-TEMPLATE.md)　**実例**: [REQ-DASH-dashboard.md](example/docs/device-gui/requirements/REQ-DASH-dashboard.md)

---

## 4. I-02 デザイン HTML/CSS

ダッシュボードのデザインは、多くの場合デザイナーの静的な HTML/CSS で届きます。AI がそれを Angular のテンプレートへ写すので、次の規則で整えます。

| 規則 | 内容 |
| --- | --- |
| 1 画面 1 ファイル | `design/<screen>.html` と `design/<screen>.css`。共通のトークンは CSS の `:root` に変数で置く |
| `data-ui-id` | 実装が再現し、テストが指すすべての要素に付ける。形は `^[a-z][a-z0-9-]*$`（kebab-case）。**全画面を通じて一意** |
| 名前の付け方 | `<対象>-<種類>`（`start-button`・`setpoint-input`・`device-state-badge`・`alarm-list`）。表示名ではなく役割で付け、文言が変わっても ID を変えない |
| 繰り返す要素 | 一覧の行は**代表の 1 行だけ**に付ける（`alarm-row`）。2 行目以降のサンプル行には付けない（同じ ID が 2 つあるとエラー） |
| ダイアログ・バナー | 条件付きで出る要素（確認ダイアログ・通信途絶のバナー・エラー文言）も、表示した状態のサンプルとして HTML に置き、ID を付ける |
| 状態ごとの見た目 | 状態で変わる見た目は CSS のクラス（`badge--running`・`door--open`）で表し、HTML には 1 つの状態だけ置く。クラス名は UI Bindings の `map` に書く |
| 文言 | ラベル・ボタン・メッセージは**本番の文言をそのまま**書く。実装はそのまま写す。ダミーの値（温度の数字など）は「値」であって文言ではない |
| テストが確かめる値 | 色など、テストで確かめる CSS の値には `/* (test) */` と書いておく |
| 装飾だけの要素 | 振る舞いを持たない要素に ID を付けたら、UI Bindings の `static:` に並べる |

- **デザイナーの HTML には `data-ui-id` が付いていないのがふつうです。** AI に付けさせます（skill `device-gui-design-ui-ids`）。
  属性を足すのは道具 `aidlc angular-ui-ids` で、開始タグに ` data-ui-id="…"` を差し込むだけです（文言・構造・クラス・改行は変えない）。
  AI は要素の番号と名前の表を出し、デザイナーか開発リーダーが承認してから `--assign <番号>=<ui-id> --write` で付けます。
  一度付けた ID は、対応表・ケース・コードが参照するので変えません。
- **差し替えに備えて記録する**: 付けたら `--record design/<screen>.ui-ids.yaml` で、各 ID の手がかり（タグ・文言・クラス・属性・親の文言・順番）を記録します。
  デザイナーが新しい版（ID の無い HTML）を届けたら、`--apply design/<screen>.ui-ids.yaml` で付け直します。一致度で要素を選び、
  曖昧なもの・見つからないもの・新しく足された押せる要素は付けずに一覧にするので、AI が名前の案を出し、人が承認します。
- **押せる要素は必ず ID か `data-ui-ignore`**: ボタン・入力欄・選択肢・リンク・`role="button"` などに ID が無いと、`aidlc angular-ui-ids` と
  `angular-bindings-check` がエラーにします。画面の一部でない要素（別画面へのリンクなど）には `data-ui-ignore="<理由>"` を付けます。
- **検査**: `angular-bindings-check` が、デザインの `data-ui-id` と対応表の要素が 1 対 1 か（過不足・重複）を確かめます。P7 で生成したテンプレートにも同じ ID があるかを確かめます。
- **実例**: [dashboard.html](example/docs/device-gui/design/dashboard.html)・[dashboard.css](example/docs/device-gui/design/dashboard.css)

---

## 5. I-03 REST API 仕様（OpenAPI）<a id="i-03-rest-api-openapi"></a>

| 規則 | 内容 |
| --- | --- |
| `operationId` | すべての操作に一意に付ける。1 `operationId` = API サービスの 1 メソッド = 装置モデルの 1 コマンド（書き込み系） |
| コマンドと状態を分ける | 装置を動かす操作（POST / PUT / PATCH / DELETE）と、状態を読む操作（GET）を分ける。GUI は装置状態を GET（例 `getDeviceStatus`）で読み、コマンドの結果も状態の変化で確かめる |
| 非同期のコマンド | 受け付けた時点で返す操作は `202` と受付の応答（例 `CommandAccepted`）を定義する。完了は状態の GET か、ジョブの GET（`/jobs/{id}`）で確かめると書く |
| エラー | 装置が実際に返すステータスをすべて書く（`400` 入力不正・`409` 状態やインターロックで拒否・`503` 処理中・`404`）。本文は共通の `ApiError`（`code`・`message`・`fieldErrors`）にし、`code` の値（`INTERLOCK_DOOR_OPEN` など）を列挙する |
| 値の範囲 | 設定値の範囲・単位・刻みは schema の `minimum`・`maximum`・`multipleOf`・`enum`・`description` に書く（画面の入力検査の正本） |
| `servers` | ベースパス（`/api/v1`）を `servers.url` に書く。受け入れケースの API 行は `servers` を含めた実パスで書く |
| 全画面共通の操作 | ヘッダの時計など、特定の画面に結び付けない操作には `x-ui-binding: shared` を付ける（未結合の警告を止める） |

- **検査**: P5 で `angular-bindings-check` が `call` と `request` と `source.path` を、`angular-device-check` がコマンドと状態の読み取り先とエラー表のステータスを突き合わせます。
  装置を変える操作で装置モデルに無いものは警告になります（モデルの漏れを見つけるため）。
- **I-07 実機の応答サンプル**: 実機や試作機から採った応答を `api/examples/<operationId>-<status>.json` に置くと、P4 で OpenAPI と食い違いがないかを AI に突き合わせさせられます。
  シミュレータとモックの値もここから取らせます。
- **OpenAPI がまだ無いとき**: コマンド一覧・表・メモ・既存のサービス・実機の応答を `api/sources/`（と `api/examples/`）に置き、
  skill `device-gui-openapi-draft` に**たたき台**を作らせます（P2 の 2-3b）。たたき台では、根拠を `x-draft-source` に、人が決めることを `x-review` に書かせます。
  `x-review` が 1 つでも残っていれば、`aidlc angular-openapi-check` と `aidlc angular-device-check` がエラーにするので、たたき台のまま先へは進めません。
  装置担当が `api/openapi-review.md`（検査の `--review` が書く表）に答え、文書を直して印を消したものが I-03 です。

  ```yaml
  /device/emergency-stop:
    post:
      operationId: emergencyStop
      x-draft-source: "sources/command-list.md #7"
      responses:
        "202": { $ref: "#/components/responses/Accepted" }
      x-review:
        question: "非常停止が断られる・失敗する応答はあるか"
        safety: true
        owner: 装置担当
  ```
- **検査（OpenAPI 単体）**: `aidlc angular-openapi-check <file> [--review <out.md>]`。`operationId` の有無と重複、応答の有無、装置を変える操作のエラー応答、エラー本文の `code`、
  数値の入力の範囲、`servers`、残っている `x-review` を確かめます。装置モデルや UI Bindings が無くても動きます。
- **実例**: [device-api.openapi.yaml](example/docs/device-gui/api/device-api.openapi.yaml)（確定版）、[sources/](example/docs/device-gui/api/sources/command-list.md) と [openapi-draft.yaml](example/expected-outputs/openapi-draft.yaml)（元データとたたき台）

---

## 6. I-04 装置モデル（`device-model.yaml`）

装置制御 GUI では、**画面の状態**（読み込み中・送信中など。UI Bindings が持つ）とは別に、**装置の状態**（待機・運転・一時停止・異常など）があります。
「どのコマンドを、装置がどの状態のときに許すか」「確認を挟むか」「非常停止はどう扱うか」を AI が推測すると、危険側に倒れます。
装置モデルはそれを人が定義する場所で、`aidlc angular-device-check` が機械で確かめます。

### 6.1 書式

```yaml
version: 1
device: <装置の ID（kebab-case）>
apiSpecs: [docs/device-gui/api/<device>-api.openapi.yaml]   # プロジェクト相対

state:                                  # 装置の状態と、GUI がそれを読む場所
  values: [idle, preparing, running, paused, stopping, fault, maintenance]
  source: { call: getDeviceStatus, path: $.state, poll: 1s }
  staleAfter: 3s                         # この時間読めなければ表示を「古い」とみなす

transitions:                            # 装置側の状態遷移（テスト観点と実機確認の元）
  - { from: idle, to: preparing, by: startRun }        # by: コマンドの operationId
  - { from: preparing, to: running, by: "event:ready" } # 装置が自分で変わるときは event:<名前>
  - { from: "*", to: fault, by: "event:fault" }        # "*" はどの状態からでも

commands:                               # キー = OpenAPI の operationId（書き込み系の操作）
  startRun:
    allowedIn: [idle]                    # 許す装置状態。どれでもよければ any
    confirm: required                    # required | none（既定 none）
    priority: normal                     # normal | emergency（非常停止だけ emergency）
    safety: [SAF-001, SAF-002]           # この命令に効く安全制約
    expect: { state: [preparing, running], within: 10s }   # 受け付け後に装置が至るべき状態と時間
    requirements: [FR-DASH-03]
  firmwareUpdate:
    allowedIn: [maintenance]
    ui: none                             # 画面に出さないコマンド（理由をコメントで書く）

safety:                                 # 安全制約。ID は SAF-<番号>
  SAF-001:
    kind: interlock                      # interlock | confirm | limit | emergency | stale | permission | lockout | other
    statement: 扉が開いているときは運転開始・再開を操作できない（装置も 409 INTERLOCK_DOOR_OPEN で拒否する）
    requirements: [FR-DASH-03]

errors:                                 # エラー表。画面の文言はここから一字一句そのまま使う
  validation: { http: [400], message: "設定温度は 20〜80 ℃ の整数で入力してください。" }
  interlock: { http: [409], codes: [INTERLOCK_DOOR_OPEN], message: "扉が開いています。扉を閉めてから操作してください。" }
  busy: { http: [503], message: "装置が処理中です。しばらくしてから再度操作してください。" }
  default: { message: "操作に失敗しました。" }

timing:                                 # 時間の制約（5s・500ms・2min の形）
  requestTimeout: 5s
  statusPoll: 1s
```

### 6.2 安全制約の種類と、画面・テストへの写し方

| kind | 意味 | 画面（UI Bindings）での写し方 | 受け入れケースで確かめること |
| --- | --- | --- | --- |
| `interlock` | 装置の条件（扉・圧力・温度など）が整わないと操作させない | 要素の `enabledWhen` に条件（`device.doorClosed` など）。装置も拒否するので `errors` に対応する種類を置く | 条件が整わないと押せない／装置が拒否したら文言を出す |
| `confirm` | 確認してから送る | 操作に `confirm: { dialog, message }`、ダイアログの「実行」に `confirms:`、「キャンセル」に `cancels:`（キャンセルをバックエンドに伝えるかはダイアログごとに I-10 で決める） | 「実行」で送る／「キャンセル」ではコマンドを送らない |
| `limit` | 設定値の範囲・刻み | 入力の `validate`。範囲は OpenAPI の schema が正本 | 範囲外は送らずにエラー文言／範囲内は送る（境界値） |
| `emergency` | 非常停止 | `enabledWhen` を付けない。`confirm` を付けない。送信中でも押せる | どの状態でも確認なしで即座に送る（通信途絶中も含む） |
| `stale` | 状態が読めない・古い | `device.stale` で非常停止以外を無効にし、バナーを出す | 状態の取得が失敗し続けたらバナーを出し、操作を止める |
| `lockout` | 二重送信・同時操作の防止 | 画面の状態 `sending` の間は他のコマンドの `enabledWhen` を偽にする | 応答待ちの間は他の操作を押せない |
| `permission` | 権限 | `enabledWhen`・`visibleWhen` に権限（`user.role`） | 権限の無い利用者に出さない・押せない |
| `other` | 上のどれでもない | 制約の文に従う | 制約の文に従う |

### 6.3 検査が確かめること（`aidlc angular-device-check`）

| Level | 相手 | エラー（直すまでゲートを通さない） | 警告（人が判断する） |
| --- | --- | --- | --- |
| 1 | モデル自身 | 雛形の `<...>`・`UNKNOWN` が残っている、状態名・ID の形、`allowedIn` と遷移の両端が状態にある、`safety` の参照先がある、種類の綴り、非常停止が `any` で確認なし、時間の書式 | どのコマンドからも参照されない interlock / confirm / emergency / lockout の制約、非常停止のコマンドが無い |
| 2 | OpenAPI（`apiSpecs`） | コマンドと `state.source` が `operationId` にある、複数 `apiSpecs` 間の重複 `operationId`、状態のパスが応答にある、たたき台の `x-review` が残っていない | コマンドが GET、エラー表のステータスを返す操作が無い、**装置を変える操作がモデルに無い** |
| 3 | UI Bindings（`--bindings` / `--record`） | 状態で制限されるコマンドの `enabledWhen` が無い・装置状態を肯定形で確かめていない・`allowedIn` に無い状態を許す、`stale` の制約があるのに `!device.stale` が無い、`lockout` の制約を持つコマンドに `state == 'ready'` と `transition: sending` が無い、確認必須なのに `confirm`・ダイアログ・「実行」・「キャンセル」が無い、「実行」「キャンセル」が `press` 以外、「キャンセル」が確認したコマンドそのものや装置のコマンドを呼ぶ、コマンドを `press` 以外（`onEnter`・データの取得元・他のイベント）から送る、非常停止に `enabledWhen`・`visibleWhen`・`transition`・`confirm` がある、非常停止を送る要素が無い、**どの要素からも呼ばれないコマンド（`ui: none` を除く）**、対応表に `x-review` が残っている | `allowedIn` の一部の状態を許さない（より厳しい）、装置状態を表示する要素が無い |
| 4 | 受け入れケース（`--cases` / `--record`） | **どのケースも検証しない安全制約がある**、`expectedApi` のリクエスト本文が契約のスキーマに無いプロパティを含む（または本文のない操作に本文を指定） | どのケースも要求を確かめないコマンドがある、契約に無いパス・未宣言のモック応答ステータス |

`--matrix <file>` で「安全制約 → コマンド → 画面要素 → ケース」の追跡表を書きます。P5・P8 のゲートで人がこの表を見て、意味として正しいかを判断します。

- **書く人**: 装置担当が下書きし、安全の責任者が `safety` を承認します。AI に下書きさせてもよい（skill `device-gui-device-model`）が、AI は分からない値を `UNKNOWN` のまま残し、人が埋めます。
- **実例**: [device-model.yaml](example/docs/device-gui/device/device-model.yaml)　**雛形**: [kit/templates/device/device-model.yaml](kit/templates/device/device-model.yaml)

---

## 7. I-05 画面・操作環境の制約

ハードウェアと設置環境の制約は、コードの書き方を直接変えます。表で書きます（雛形 [panel-constraints.md](kit/templates/device/panel-constraints.md)）。

| 項目 | 例 | 実装への影響 |
| --- | --- | --- |
| 画面 | 1280 × 800、横置き、ページのスクロールなし | レイアウトはデザインの寸法で固定 |
| 入力 | タッチのみ、マウスのホバー無し、キーボード無し | ホバーだけの表示を作らない。タッチ最小 56px。数値は画面のテンキー |
| ブラウザ | 組込みの Chromium 9x（WebView） | 使える CSS・JS の上限。ポリフィル（Angular 12 の `browserslist`） |
| CPU / メモリ | 低性能の ARM | 初回のバンドル上限（`angular.json` の budgets）、重いライブラリとアニメーションを避ける |
| 通信 | 装置内のローカル HTTP、処理中は遅い | タイムアウト、キー入力ごとに送らない、ポーリングの間隔 |
| 同時操作 | 操作パネルと GUI の両方から操作されうる | 書き込みの後は必ず読み直す。画面の値を装置の値で上書きする |
| 電源断 | いつでも起こりうる | 画面の外に未保存の状態を持たない。`localStorage` に設定を置かない |
| 言語・フォント | 日本語、Noto Sans JP 内蔵 | Web フォントを読まない。文言はデザインから |

---

## 8. I-06 受け入れケース（テストファーストの観点・条件・項目）

最終ゲートの基準です。要件と装置モデルから、**実装より前に**テスト担当が書きます。書き方と読める形式は [02. 入力物 §4](../02-inputs.ja.md#human-acceptance-spec) が正本で、装置制御では次を足します。

| 規則 | 内容 |
| --- | --- |
| 安全制約ごとに 1 件以上 | `SAF-*` を、それを確かめる**項目の** `要求ID` に書く（観点にまとめて書くと、関係のない項目まで「確かめた」ことになる） |
| 否定のケース | 「押せない」「送信されない」を必ず書く（インターロック・確認のキャンセル・範囲外・通信途絶）。「送信されない」は期待結果に `<METHOD> <パス> は送信されない` と書く |
| 装置の状態を条件にする | 条件（`C-01: 待機中で扉が閉じている`）と、状態取得のモック応答（`GET /api/v1/device/status -> 200 {...}`）で装置の状態を作る |
| 時間に関わるケース | 通信途絶・タイムアウトは「3 秒以上待つ」のように時間を書く。E2E は固定の待ち時間でなく、時計の操作か条件待ちで実装する |
| 要素の指し方 | `@<ui-id>`（デザインの `data-ui-id`）だけで指す。文言や位置で指さない |
| 変えない | 書いた後に AI に変えさせない。変えるときは人が元のファイルを直し、`aidlc angular-cases` で変換し直す（ハッシュで検知される） |

- **書き方の手順**: 観点（何を確かめるか）→ 条件（装置と画面の状態）→ 項目（手順・期待結果・期待 API）の順に書きます。AI に下書きさせる場合は skill `device-gui-test-first` を使い、人が承認します。
- **実例**: [acceptance-cases.md](example/docs/device-gui/tests/acceptance-cases.md)（16 件。安全制約 6 件をすべて項目で確かめる）

---

## 9. I-08 プロジェクト規約（`project.md`）

AI-DLC が全工程で読む、このプロジェクト固有の規則です。雛形 [project-memory.md](kit/templates/project-memory.md) を `aidlc/spaces/<space>/memory/project.md` に写して埋めます。必ず書くこと:

- Angular・TypeScript・Node の版と「機能開発の中で上げない」こと、アプリ用と道具用の Node の切り替え方
- コマンド（ビルド・単体テスト・lint・E2E・シミュレータ）
- 既存の共通部品（API クライアントのラッパー・エラーの型・確認ダイアログ・トースト・ポーリングの仕組み）と、その場所（P1 の流用カタログで確定）
- Reuse（変えない）と Append-only（追記だけ）のファイル（判断 D-05）
- 判断 D-01〜D-05 の結果
- 装置制御の禁止事項（例: 非常停止を無効にしない、装置状態を画面の中だけで推測して操作を許さない、コマンドを自動で再送しない）

---

## 10. I-10 画面と API の対応表（`<screen>.ui-bindings.yaml`）<a id="ui-bindings-file"></a>

デザインの要素ごとに、**どの API 操作を呼ぶか**・**どの項目を表示するか**・**どの装置状態で押せるか**・**確認ダイアログが要るか**を書く、対応の正本です。
これまで AI が機能設計（P5）で `frontend-components.md` に書いていた `## UI Bindings` を、P2 で人が確定する入力に前倒ししたものです。
P5 の `frontend-components.md` は表を写さず `bindingsFile:` で指すだけにし、表を 2 か所に持ちません。

- **形式**: YAML。1 画面 1 ファイル。書式は `angular` プラグインの UI Bindings と同じ（`screens.<id>.elements.<ui-id>` に `kind`・`source`・`enabledWhen`・`visibleWhen`・`on.press`）。
  雛形 [ui-bindings.template.yaml](kit/templates/bindings/ui-bindings.template.yaml)、式の語彙と写し方は skill `device-gui-bindings`。

| 書くこと | 書き方 | 装置モデルからの写し方 |
| --- | --- | --- |
| 呼ぶ API | `on.press.call: <operationId>`（本文は `request`、結果は `success`・`errors.<種類>`） | コマンドのキー |
| 表示する項目 | `source: { call, poll, path }`、値ごとの見た目は `map` | `state.source`・`timing` |
| 押せる状態 | `enabledWhen`（`device.state`・`device.stale`・`device.<項目>`・画面の `state`） | `allowedIn`、`stale`・`lockout`・`interlock` の制約 |
| 確認ダイアログ | `on.press.confirm: { dialog, message }` と、ダイアログのボタンの `confirms`・`cancels` | `confirm: required` |
| キャンセルの通知 | 「キャンセル」に `call: <通知の operationId>`（伝えないなら `call` を書かない） | —（装置モデルには書かない。デザインの操作仕様と OpenAPI を突き合わせてダイアログごとに決める） |
| 非常停止 | `enabledWhen`・`visibleWhen`・`confirm`・`transition` を**付けない** | `priority: emergency` |
| 画面に出さない操作 | 表の先頭の `unbound: { <operationId>: "<理由>" }` | — |

- **作り方**: skill `device-gui-bindings-draft` が、デザイン・OpenAPI・装置モデル・要件からたたき台を作ります。根拠は `x-draft-source`、
  人が決めることは `x-review`（OpenAPI のたたき台と同じ印）。`aidlc angular-bindings-check <file> --review bindings/bindings-review.md` が答える表を書き、
  装置担当・要件担当・安全の責任者が答えます。AI が反映して印を消し、印が 0 になったものが I-10 です。
- **双方向の網羅**（`aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage`。CI でも走る）:
  - デザインの側: 押せるのに ID の無い要素、ID はあるが表に無い要素、`on` の無いボタン、`bind` の無い入力、押せるのに `static` に入れた要素 → エラー
  - API の側: どの要素からも呼ばれない操作（`unbound:` と、OpenAPI の `x-ui-binding: shared` を除く）→ エラー
  - 安全の側（`aidlc angular-device-check --bindings`）: 状態条件の無いコマンド、確認ダイアログの無い確認付きコマンド、条件の付いた非常停止、画面から呼ばれないコマンド → エラー
- **テストへ**: `aidlc angular-binding-tests` が表と装置モデルからテストの観点（`BT-<ui-id>-<観点>`）を作り、受け入れケースとスペックの題名に照合します（P6・P7）。
- **実例**: [dashboard.ui-bindings.yaml](example/docs/device-gui/bindings/dashboard.ui-bindings.yaml)（確定版）、[ui-bindings-draft.yaml](example/expected-outputs/ui-bindings-draft.yaml)（たたき台。印 5 件）

---

## 11. 準備完了の定義（Definition of Ready）<a id="definition-of-ready"></a>

P3 以降へ進む前に、次がすべて満たされていること。`docs/device-gui/README.md` のチェックリストに日付と確認者を残します（skill `device-gui-inputs-ready` が点検を手伝います）。

- [ ] I-01 要件に ID があり、未確定事項に決める人と期限がある。安全制約の本文は書かず `SAF-*` を参照している
- [ ] I-02 デザインのすべての操作要素・表示要素・ダイアログ・バナーに `data-ui-id` があり、重複が無い。文言が本番のもの
- [ ] I-03 OpenAPI のすべての操作に `operationId` があり、装置が返すエラーのステータスと `code` がすべて書かれている。設定値の範囲が schema にある。`aidlc angular-openapi-check` がエラー 0（たたき台の `x-review` が残っていない）
- [ ] I-04 装置モデルを `aidlc angular-device-check docs/device-gui/device/device-model.yaml` にかけて、エラー 0（この時点では Level 1〜2）。安全の責任者が `safety` を承認した
- [ ] I-05 画面・操作環境の制約が表で書かれている
- [ ] I-06 受け入れケースを `aidlc angular-cases docs/device-gui/tests/<file> --out /tmp/cases` で変換でき、警告を人が判断した。すべての `SAF-*` に項目がある
- [ ] I-08 `project.md` に版・コマンド・共通部品・禁止事項・判断 D-01〜D-05 がある
- [ ] I-02 のデザインが `aidlc angular-ui-ids` でエラー 0 で、記録 `design/<screen>.ui-ids.yaml` がある
- [ ] I-10 `aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage` がエラー 0（`x-review` が残っていない）。安全の責任者が `binding-matrix.md` で確認ダイアログと状態条件を確かめた
- [ ] `DEVICE_GUI_SPECS= bash docs/device-gui/ci/device-gui-checks.sh` がエラー 0
- [ ] 入力の版（ファイルの git のコミット）を `docs/device-gui/README.md` に記録した

---

**次のステップ**: [03. 工程別の手順](03-workflow.ja.md)
