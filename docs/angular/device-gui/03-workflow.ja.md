# 03. 工程別の手順

[← 02. インプットの定義と配置](02-inputs.ja.md) | [次: 04. Angular 12 での書き方 →](04-angular12.ja.md)

工程 P0〜P9 を順に説明します。各工程は同じ形で書いています。

- **目的**と**入力**
- **手順**（人 = 👤、AI = 🤖）と、AI に渡す**依頼文**（全文は `docs/device-gui/prompts/` に入っています。`kit/install.sh` が置きます）
- **成果物**と**ゲート**（⚙ = 機械の検査、👁 = 人のレビュー）
- うまくいかないときの**戻り先**

AI-DLC の段（stage）の一般的な動きと、各段の `angular` プラグインの追加分は [03. 開発フロー](../03-workflow.ja.md) が正本です。ここでは装置制御 GUI での**使い方**を書きます。

---

## 工程と AI-DLC の段の対応

| 工程 | AI-DLC の段 | 依頼文 | 使う skill |
| --- | --- | --- | --- |
| P0 準備 | — | `P0-setup.md` | — |
| P1 既存コード解析 | `reverse-engineering` | `P1-as-is.md` | `device-gui-as-is` |
| P2 入力の準備完了 | （工程外。Gate 0） | `P2-inputs-ready.md` | `device-gui-inputs-ready`・`device-gui-design-ui-ids`・`device-gui-openapi-draft`・`device-gui-openapi-review`・`device-gui-device-model`・`device-gui-test-first`・`device-gui-bindings-draft` |
| P3 要件 | `requirements-analysis`（＋ `refined-mockups` は既存デザインを正本として通す） | `P3-start-intent.md` | — |
| P4 契約 | `contract-design` | `P4-contract.md` | `device-gui-openapi-review` |
| P5 機能設計 | `units-generation` → `functional-design` | `P5-functional-design.md` | `device-gui-bindings` |
| P6 テストファースト | `build-and-test` の Step 8a を前倒し | `P6-test-first.md` | `device-gui-e2e`・`device-gui-simulator`（観点は `aidlc angular-binding-tests`） |
| P7 コード生成 | `code-generation` | `P7-code-generation.md` | `device-gui-angular12-impl`・`device-gui-review` |
| P8 受け入れ | `build-and-test` | `P8-acceptance.md` | `device-gui-e2e`・`device-gui-review` |
| P9 実機確認 | （工程外） | `P9-hil-and-release.md` | `device-gui-simulator` |

**スコープの選び方**: 既存コードへの機能追加なので `feature` スコープを基本にし、この手順で使わない段（Ideation の市場調査・チーム編成、Operation の段など）は
[Interactive Composer](../../guide/05-1-interactive-composer.md) で外すか、段の開始時に「この段は飛ばす」と伝えます。AI-DLC は人の明示の指示で段を飛ばせます（記録が残ります）。
飛ばしてよい段と、飛ばしてはいけない段（`reverse-engineering`・`requirements-analysis`・`contract-design`・`functional-design`・`code-generation`・`build-and-test`）を P0 で `project.md` に書いておきます。

---

## P0 準備<a id="p0-prepare"></a>

**目的**: 環境を整え、キットを入れ、人が最初に決めること（D-01〜D-05）を決める。手順は [01. 環境と準備](01-environment.ja.md)。

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 0-1 | 👤 | アプリ用 Node で `npm ci`・`ng build`・`ng test` が通ることを確かめる |
| 0-2 | 👤 | AI-DLC と 2 つのプラグインを入れ、`aidlc config`・`aidlc doctor` |
| 0-3 | 👤 | graphify と Angular CLI MCP（ブリッジ）を設定する |
| 0-4 | 👤 | `kit/install.sh` でキットを入れ、`docs/device-gui/project-memory.md` を `aidlc/spaces/<space>/memory/project.md` に写す |
| 0-5 | 🤖 | 依頼文 `P0-setup.md`: 環境を点検し、`aidlc angular-env` と MCP の `list_projects` の結果を報告する（何も変えない） |
| 0-6 | 👤 | 判断 D-01〜D-05 を決め、`project.md` に書く（D-05 は P1 の後で確定） |

**ゲート**: ⚙ `aidlc doctor` に失敗が無い、`aidlc angular-env` の Node が範囲内。👁 `angular-env` の版・API・テストの道具が実態と合う。

---

## P1 既存コードを解析する（as-is）<a id="p1-as-is"></a>

**目的**: AI が既存の Angular 12 アプリを**根拠付きで**理解し、何を流用し、どこを変えてはいけないかを人と合意する。
装置制御 GUI では特に、**既存の API クライアントのラッパー・エラーの型・ポーリングの仕組み・確認ダイアログ・装置状態の持ち方**を見つけることが要です
（見つけ損なうと AI が同じものをもう 1 つ作ります。受け入れの失敗分類 R）。

**入力**: 対象リポジトリ（`src/`・`angular.json`・`package.json`）、`aidlc angular-env` の結果、MCP の `list_projects`、graphify のグラフ。

### 標準の手順（D-01 = 標準）

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 1-1 | 👤 | `/aidlc` で作業を始める（依頼文 `P1-as-is.md`）。最初の段 `reverse-engineering` が既存コードを解析する |
| 1-2 | 🤖 | `codebase-atlas` プラグインの手順: `aidlc atlas-graph build` で全ソースを数え、codekb の全主張に `path:line` を付け、`component-inventory.md` の各部品に `**Paths**:` を書き、公開前に `aidlc atlas-graph check` を通す |
| 1-3 | 🤖 | `angular` プラグインの手順: MCP の `list_projects` でワークスペースの事実を記録（ブリッジでは `list_projects` だけ）、`aidlc angular-env` の結果を記録 |
| 1-3b | 🤖 | `aidlc angular-as-is-scan --wrapper <API ラッパーのクラス>`: graphify（LLM なし）が数えない構造（ルート・コードで開くダイアログ・どこからも参照されない部品・`HttpClient` 等の直接呼び出し）を `path:line` 付きで挙げる。codekb を書いた後に `--check <codekb>` で、全部に触れているかを突き合わせる |
| 1-4 | 🤖 | skill `device-gui-as-is`: 装置制御に関わる既存部品の**流用カタログ**（API ラッパー・エラーの型・インターセプター・ポーリング・確認ダイアログ・トースト・装置状態のストア・ルート定義・メニュー）と、**境界の候補**（Reuse / Append-only）を、根拠付きで codekb に足す |
| 1-5 | 👤 | codekb を読み、`UNKNOWN` に答え、流用カタログと境界を承認する（D-05 を確定し、`project.md` に写す） |

依頼文の要点（全文は `P1-as-is.md`）:

```text
/aidlc 既存の Angular 12 アプリに、装置制御のダッシュボード画面を追加する作業を始めます。
まず既存コードを解析してください（reverse-engineering）。
- 全主張に path:line の根拠を付け、事実・推測・UNKNOWN を分けてください。
- skill device-gui-as-is に従って、装置制御に関わる既存部品の流用カタログと、
  変えてはいけない部品（Reuse）・追記だけ許す配線（Append-only）の候補を出してください。
- まだ設計もコードも書かないでください。
```

**graphify を索引として使う**: 気になる部品の周りを、全文検索より先にグラフで当たると読む場所が絞れます（結果は索引で、根拠は原典の `path:line` を開いて確かめる）。

> **graphify（LLM なし）の死角。** 検証済みの graphify は `.html` を文書として扱い（コードとして解析しない）、OpenAPI の YAML も設定ファイルとして読みません。
> そのため、`templateUrl` のテンプレートでどの子部品（`<app-confirm-dialog>` など）が使われているか、どの画面がどの API を呼ぶかのエッジはグラフにありません。
> 部品が「使われていない」と判断する前に `*.component.html` をセレクタで検索し、手順 1-3b の `angular-as-is-scan` の結果と合わせて決めます。

```bash
G=aidlc/codebase-atlas/graph/<repo>/graphify-out/graph.json
graphify explain "ApiClient" --graph "$G"                # 呼び出し元・呼び出し先・import
graphify path "DashboardComponent" "HttpClient" --graph "$G"
graphify query "where is the device status polled?" --graph "$G"
```

### 深い手順（D-01 = 深い）: Codebase Atlas で現行仕様書を起こす

既存アプリの**現行仕様書そのもの**が成果物として要る場合（既存画面を置き換える、テストの乏しい既存挙動を保つ必要がある、監査や引き継ぎで仕様書を残す）に、
標準の手順の**前に**行います。対象には触れず、隣に仕様書用の別リポジトリを作ります。

```bash
git clone https://github.com/sun-flat-yamada/codebase-atlas.git
./codebase-atlas/init.sh /path/to/your-device-gui device-gui maintenance --playbook angular-typescript
# 作られた /path/to/your-device-gui-spec/ を「別のセッションで」開き、AI に spec-extraction/AGENTS.md を読ませて Phase 0 から進める
```

- Phase 0〜4（取り込み → コードグラフ → 分析 → 29148 準拠の仕様 → 監査）を進め、`spec-extraction/03-audit/gates.sh` が通れば完了です。
  `angular-typescript` Playbook が画面・ルート・HTTP 呼び出しの数え方（分母）を持ち、graphify が独立に数え直します（`G-GRAPHIFY`）。
- できた `specs/`（画面とルート・状態・HTTP 境界の仕様）を、AI-DLC の `aidlc/spaces/<space>/knowledge/as-is/` に置くか、P1 の依頼文でパスを渡して codekb の根拠にします。
- サーバー側も同じリポジトリにあるなら `--playbook <サーバー側> --playbook angular-typescript` で併用します（Playbook の README 参照）。

**ゲート**: ⚙ `atlas-citations`・`atlas-coverage` の指摘 0（graphify 未導入なら `atlas-coverage` は `not_checked`）。⚙ `aidlc angular-as-is-scan --check <codekb>` がエラー 0。
👁 流用カタログに API ラッパーとエラーの型が載っている。Reuse / Append-only の線引きに納得できる。`angular-env` の版とコマンドが codekb にある。

**戻り先**: 重要なフォルダが `## Outside Components` に落ちている → 1-2 をやり直させる。流用カタログが空 → 「`HttpClient` を使っている箇所と、それを包むクラスを全部挙げて」と具体的に頼む。

---

## P2 入力の準備完了（Gate 0）

**目的**: I-01〜I-10 を [02. インプット §11](02-inputs.ja.md#definition-of-ready) の DoR まで揃える。**ここで手を抜くと、以降の全工程で AI が推測します。**

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 2-1 | 👤 | 要件（I-01）・デザイン（I-02）・OpenAPI（I-03）・制約（I-05）を `docs/device-gui/` に置く |
| 2-2 | 🤖 | skill `device-gui-design-ui-ids`: `aidlc angular-ui-ids` で ID の無い押せる要素と要素の番号を出し、名前の表（命名規則・繰り返し要素・ダイアログ）を出す |
| 2-3 | 👤 / 🤖 | 名前を承認する。AI が `--assign <番号>=<ui-id> --write` で属性だけを足し、`--record design/<screen>.ui-ids.yaml` で手がかりを記録する。**デザイナーが HTML を差し替えたら**、`--apply` で記録から付け直し、曖昧なもの・新しい要素だけを人が決める |
| 2-3b | 🤖 / 👤 | （OpenAPI がまだ無いとき）skill `device-gui-openapi-draft`: 人が指定した元データ（`api/sources/` のコマンド一覧・表・メモ、既存のサービス、実機の応答、デザイン）から OpenAPI の**たたき台**を作る。根拠を `x-draft-source`、決めることを `x-review` に残し、`aidlc angular-openapi-check --review` で質問の表 `api/openapi-review.md` を出す。装置担当が答え、AI が反映して印を消す（全部消えるまで繰り返す） |
| 2-4 | 🤖 | skill `device-gui-openapi-review`: OpenAPI の不足（`operationId`・エラーのステータスと `code`・範囲・非同期の扱い）を**質問の形で**出す。実機の応答サンプル（I-07）があれば突き合わせる |
| 2-5 | 👤 | 装置担当が OpenAPI を直す（AI に直させる場合も、装置の実際を知る人が承認する） |
| 2-6 | 🤖 / 👤 | skill `device-gui-device-model`: 要件・OpenAPI・取扱説明書（I-09）・既存コードから装置モデル（I-04）の**下書き**を作り、分からない値を `UNKNOWN` で残す。装置担当が埋め、安全の責任者が `safety` を承認する |
| 2-7 | 🤖 / 👤 | skill `device-gui-test-first`: 要件と装置モデルから受け入れケース（I-06）の観点・条件・項目の**下書き**を作る。テスト担当が直して確定する（以後 AI は変えない） |
| 2-7b | 🤖 / 👤 | skill `device-gui-bindings-draft`: デザイン・OpenAPI・装置モデル・要件から、画面と API の対応表（I-10）`bindings/<screen>.ui-bindings.yaml` の**たたき台**を作る。根拠を `x-draft-source`、決めることを `x-review` に残し、`aidlc angular-bindings-check --review` で質問の表 `bindings/bindings-review.md` を出す。装置担当・要件担当・安全の責任者が答え、AI が反映して印を消す。全部消えたら `--coverage` で全画面の網羅をエラー 0 にする |
| 2-8 | 🤖 | skill `device-gui-inputs-ready`（依頼文 `P2-inputs-ready.md`）: DoR を点検し、`angular-device-check`（Level 1〜2）と `angular-cases` を実行して、足りないものを一覧にする |
| 2-9 | 👤 | DoR のチェックリストに日付と確認者を書き、入力をコミットする |

```bash
aidlc angular-openapi-check docs/device-gui/api/<device>-api.openapi.yaml    # OpenAPI 単体（たたき台の x-review が残っていないか）
aidlc angular-device-check docs/device-gui/device/device-model.yaml          # Level 1〜2
aidlc angular-cases docs/device-gui/tests/acceptance-cases.md --out /tmp/cases-dryrun
aidlc angular-device-check docs/device-gui/device/device-model.yaml --cases /tmp/cases-dryrun/angular-acceptance-cases.json   # Level 4: 全 SAF にケースがあるか
aidlc angular-ui-ids docs/device-gui/design/<screen>.html                       # 押せる要素に data-ui-id があるか（画面ごと）
aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage   # 対応表: 双方向の網羅と x-review の残り
aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings docs/device-gui/bindings/<screen>.ui-bindings.yaml   # Level 3: 安全制約が画面に写っているか
DEVICE_GUI_SPECS= bash docs/device-gui/ci/device-gui-checks.sh                  # 上のすべてを CI と同じ順で（スペックはまだ無い）
```

**ゲート**: ⚙ OpenAPI・デザインの ID・対応表・装置モデルの検査がエラー 0（`x-review` が残っていない）、ケースの変換が成功し全 `SAF-*` にケースがある。
👁 DoR のチェックリストがすべて済み、安全の責任者の承認（装置モデルの `safety` と、対応表の確認ダイアログ・状態条件）がある。

---

## P3 要件（`requirements-analysis`）

**目的**: 用意した要件を AI-DLC の `requirements.md` に整理し、装置制御の安全制約と画面の対応を漏れなく入れる。

依頼文の要点（全文は `P3-start-intent.md`。P1 と同じ作業の続きなら、そのまま段を進める）:

```text
要件は docs/device-gui/requirements/REQ-DASH-dashboard.md です。
デザインは docs/device-gui/design/dashboard.html（確定済み。refined-mockups では作り直さず、これを正本として参照してください）、
OpenAPI は docs/device-gui/api/device-api.openapi.yaml、
装置モデルは docs/device-gui/device/device-model.yaml（状態・コマンド・安全制約 SAF-*・エラー表の正本）、
受け入れケースは docs/device-gui/tests/acceptance-cases.md（確定済み。変更しないでください）です。
要件 ID と SAF-* をそのまま使い、新しい ID を作らないでください。食い違いは質問してください。
```

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 3-1 | 🤖 | `requirements.md` に FR / NFR / AC を ID のまま整理し、各要件に関係する `SAF-*` を書く |
| 3-2 | 🤖 | `refined-mockups` の段では、デザイン HTML を作り直さず参照だけにする（作り直させない） |
| 3-3 | 👤 | 要件・安全制約・未確定事項が漏れなく入ったか確かめて承認する |

**ゲート**: 👁 要件 ID がすべてあり、勝手な要件が足されていない。すべての `SAF-*` がどれかの要件に結び付いている。

---

## P4 契約（`contract-design`）

**目的**: 画面が使う API を、OpenAPI ファイルを正本として固める。

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 4-1 | 🤖 | `contract-summary.md` に、OpenAPI ファイルのパスと、画面が使う操作の一覧（コマンド / 読み取り、エラー種別）を書く。OpenAPI を書き写さない |
| 4-2 | 🤖 | skill `device-gui-openapi-review`: 実機の応答サンプル（I-07）と OpenAPI の食い違い、装置モデルのエラー表と OpenAPI のステータスの食い違いを一覧にする |
| 4-3 | 👤 | 装置担当が食い違いを判断し、直すなら OpenAPI か装置モデルを直す |

**ゲート**: ⚙ `aidlc angular-device-check <model>`（Level 2）がエラー 0、装置を変える操作がすべてモデルのコマンドになっている。👁 エラーの `code` と画面の文言の対応に納得できる。

---

## P5 機能設計（`units-generation` → `functional-design`）

**目的**: 画面の振る舞いを部品の設計につなぎ、装置モデルの安全制約が画面で守られることを機械で確かめる。**ここが最も重要なゲートです。**
画面と API の対応は、P2 で確定した I-10 の対応表が正本です。`frontend-components.md` の `## UI Bindings` は表を写さず `bindingsFile:` で指します
（対応表を使わないプロジェクトでは、ここで表を直接書きます）。

依頼文の要点（全文は `P5-functional-design.md`）:

```text
functional-design では skill device-gui-bindings に従ってください。画面と API の対応の正本は docs/device-gui/bindings/<screen>.ui-bindings.yaml です。
frontend-components.md の ## UI Bindings には bindingsFile: だけを書き、対応表は直さず、変えたいところは Assumptions に書いて質問してください。
- 書いたら次の 3 つを実行し、エラーを 0 にしてからゲートに出してください。追跡表も添えてください。
  aidlc angular-bindings-check <frontend-components.md> --matrix <unit>/binding-matrix.md
  aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings <frontend-components.md> --matrix <unit>/safety-matrix.md
  aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage
- 装置モデルやデザインが間違っていると思ったら、直さずに質問してください。
```

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 5-1 | 🤖 / 👤 | `units-generation`: Unit の切り方を判断 D-02 に合わせる（1 画面 1 Unit が基本） |
| 5-2 | 🤖 | `functional-spec.md` に画面の状態機械（`loading → ready ⇄ sending`、`error`）を散文で、`frontend-components.md` に部品構成と `## UI Bindings`（`bindingsFile:` で I-10 を指す）を書く |
| 5-3 | 🤖 | 2 つの検査を通し、`binding-matrix.md`（要素 × 操作 × 結果）と `safety-matrix.md`（安全制約 × コマンド × 要素 × ケース）を出す |
| 5-4 | 👤 | 下の確認項目で承認する |

👁 **人が確かめること**（機械では分からない意味の正しさ）:

- [ ] 各ボタンの `enabledWhen` が、装置モデルの `allowedIn` と安全制約の意味どおり（例: 運転開始は「待機中 かつ 扉が閉 かつ 通信が生きている かつ 送信中でない」）
- [ ] 非常停止に `enabledWhen` も `confirm` も無い。画面がどの状態でも押せる
- [ ] 各エラー種別（`interlock`・`state-conflict`・`busy`・`validation`・`default`）の行き先と文言が、装置モデルのエラー表と一致する
- [ ] ポーリングの周期が装置モデルの `timing` と一致し、画面を離れたら止まる（`onEnter` と `source.poll`）
- [ ] `safety-matrix.md` で、すべての `SAF-*` に画面要素がある（`stale`・`lockout` のように画面全体に効くものは、全コマンドの `enabledWhen` に入っている）
- [ ] `Assumptions` に書かれた食い違いの解釈で問題ない

**ゲート**: ⚙ `angular-ui-bindings` センサー（ゲートで自動）と `angular-device-check` がエラー 0。👁 上の確認項目。

**戻り先**: 装置モデル・対応表の不足が見つかった → P2 に戻って装置担当が直す（AI に直させない）。

---

## P6 テストファースト（ケースの変換と E2E の骨組み）

**目的**: 実装より前に、受け入れケースを E2E テストにして「赤」の状態を作る。AI は以後、テストを緑にするためにコードを書きます。

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 6-1 | 🤖 | `aidlc angular-cases docs/device-gui/tests/acceptance-cases.md --out <record>/construction/build-and-test`。警告（使われない条件・項目の無い観点・手順の無い項目）を人に出す |
| 6-2 | 👤 | 警告を判断する。直すなら元のケースファイルを人が直し、6-1 をやり直す |
| 6-3 | 🤖 | `aidlc angular-device-check <model> --record <record>`（Level 3〜4）で、全 `SAF-*` にケースがあることを確かめる |
| 6-3b | 🤖 | `aidlc angular-binding-tests docs/device-gui/bindings/*.ui-bindings.yaml --model <model> --cases <record>/construction/build-and-test/angular-acceptance-cases.json --out <record>/construction/build-and-test`: 対応表と装置モデルから、テストの観点（`BT-<ui-id>-<観点>`。押すと送る・許されない装置状態では送らない・インターロック・通信途絶・送信中・確認の実行とキャンセル・エラーの種類・表示・非常停止は常に送る）を `binding-tests.md` に書き、受け入れケースがどれを覆うかを表にする |
| 6-4 | 🤖 | skill `device-gui-e2e`（依頼文 `P6-test-first.md`）: 判断 D-03 の場所（推奨 `acceptance/`）に、1 ケース 1 テスト・タイトル `[<ケース ID>]`・`[data-ui-id]` だけで選ぶ・REST をケースどおりに差し替える E2E を書く。受け入れケースが覆わない E2E の安全の観点も、1 観点 1 テスト（題名は `BT-…` から）で書く。まだ画面が無いので**失敗するのが正しい** |
| 6-5 | 🤖 | （D-04 で置くとき）skill `device-gui-simulator`: 装置モデルどおりに状態が変わる装置シミュレータ `tools/device-sim/` を作る（手動確認とデモ用。E2E はケースごとの差し替えを使う） |
| 6-6 | 👤 | E2E のコードを読み、期待値がケースのとおりで、弱められていない（`.skip`・固定待ち・`force: true` が無い）ことを確かめる。`binding-tests.md` の観点の数と、ケースが覆わない安全の観点を見る |

**ゲート**: ⚙ `angular-device-check --record` がエラー 0。⚙ `angular-test-integrity` センサーの指摘 0。👁 6-6。

---

## P7 コード生成（`code-generation`）

**目的**: Angular 12 の書き方で、既存部品を流用し、境界を守って実装し、build → lint → unit を緑にする。

### 7-A 計画ゲート

依頼文の要点（全文は `P7-code-generation.md`）:

```text
code-generation の計画では、skill device-gui-angular12-impl に従ってください。
- Change Impact Map の Reuse には P1 の流用カタログの部品（API ラッパー、エラーの型、確認ダイアログ…）を、
  Append-only にはルート定義・モジュール登録・メニューを入れてください。
- Angular 12 です。standalone・inject()・signals・@if・input() は使えません。NgModule・コンストラクタ注入・RxJS・*ngIf を使ってください。
- 実装順は モデル → API サービス → 装置状態ストア（ポーリングと鮮度）→ 画面部品 → 配線（追記）→ 単体テスト です。
```

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 7-1 | 🤖 | `code-generation-plan.md` に `## Change Impact Map`（Reuse / Append-only / New・rebuild / Delete）と実装順を書く |
| 7-2 | 👤 | 計画を承認する（Reuse に編集計画が無い、Append-only が追記だけ、新しいファイルが既存の構成規約に沿う、版を上げる変更が無い） |

### 7-B 実装と検証の反復

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 7-3 | 🤖 | ファイルの塊ごとに実装し、そのたびにアプリ用 Node で `ng build`・lint・`ng test --watch=false --code-coverage` を緑まで回す（閾値 80/70/80/80） |
| 7-4 | 🤖 | テンプレートに UI Bindings の全 `data-ui-id` を付ける（ゲートで Level 4 が確かめる）。単体テストは `binding-tests.md` の `component`・`both` の観点を 1 観点 1 つの `it()`（題名は `BT-…` から）にし、`aidlc angular-binding-tests … --specs src --specs acceptance` をエラー 0 にする（安全の観点がケースにもスペックにも無いとエラー） |
| 7-5 | 🤖 | skill `device-gui-review`: 別のコンテキスト（サブエージェント）で、差分を UI Bindings・装置モデルと突き合わせる反証レビューを行い、指摘を直す |
| 7-6 | 👤 | 実装ゲート: `enabledWhen` が UI Bindings どおり、非常停止の経路にガードが無い。Reuse / Append-only は下の ⚙ が確かめる |

Append-only のファイル（`app-routing.module.ts`・共通モジュール）に触れる前に、`graphify explain "<クラス名>" --graph "$G"` で呼び出し元を確かめると、
既存の画面への波及を読む範囲が絞れます（テンプレートからの参照はグラフに無いので、セレクタ検索も併用）。

**ゲート**: ⚙ ビルド・lint・単体テスト・カバレッジが緑、`angular-test-integrity` と `angular-ui-bindings`（Level 4）の指摘 0。
⚙ `aidlc angular-binding-tests --specs` がエラー 0、CI の雛形（`bash docs/device-gui/ci/device-gui-checks.sh`）がエラー 0。
⚙ `aidlc angular-boundary-check --base <P7 を始める前のコミット>` がエラー 0（Reuse の変更 0 件、Append-only の削除行 0。読むだけで、戻しはしない）。👁 7-2・7-6。

---

## P8 受け入れ（`build-and-test`）

**目的**: 人が書いた受け入れケースを最終ゲートにする。

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 8-1 | 🤖 | P6 の E2E を実行する（依頼文 `P8-acceptance.md`）。アプリはアプリ用 Node の `ng serve`、E2E は道具用 Node |
| 8-2 | 🤖 | 失敗を分類（B 境界 / D デザイン / A API / R 流用 / T テスト / E 環境）して、その場所だけを最小に直す。**期待値は変えない** |
| 8-3 | 🤖 | 同じケースが 3 ラウンド直らなければ止め、分類付きで人に出す |
| 8-4 | 🤖 | `angular-acceptance-results.json` を書き（`report` に Playwright の JSON レポート）、ゲートのセンサーを通す |
| 8-5 | 👤 | 結果と、3 ラウンドで止まった失敗を判断する（仕様の曖昧さなら P2 へ、環境なら環境を直す） |

**ゲート**: ⚙ `angular-acceptance-gate`（実行の JSON レポートで全ケースに合格テスト、skip 0、未知の ID 0、ケースのハッシュ不変、`@ui-id` が UI Bindings にある、全期待に `aidlc-verified` の注記）と `angular-test-integrity` の指摘 0。
⚙ `aidlc angular-device-check <model> --record <record> --matrix safety-matrix.md` がエラー 0。👁 `safety-matrix.md` の全 `SAF-*` に passed のケースがある。

---

## P9 シミュレータ・実機での確認とリリース

**目的**: モックでは分からない、実機の時間・競合・通信の揺らぎを確かめる。安全に関わる確認は人が行う。

| 手順 | 誰 | 内容 |
| --- | --- | --- |
| 9-1 | 🤖 | 依頼文 `P9-hil-and-release.md`: 装置モデルの `transitions`・`safety`・`timing` から、実機確認の手順書と記録表（`docs/device-gui/hil-check.md`）を作る |
| 9-2 | 👤 | シミュレータ（`tools/device-sim/`）で通しの操作を確かめる（`ng serve --proxy-config` でシミュレータへ） |
| 9-3 | 👤 | 実機（または試作機）で、全 `SAF-*` を目視で確かめる（扉を開けて押せないこと、非常停止が即座に効くこと、通信を抜いて途絶表示が出ること、通信を抜いて非常停止を押した直後に画面を移っても失敗の文言が見えること） |
| 9-4 | 👤 | 記録表に結果と署名を残し、リリースを判断する。PR をマージする |

**仕様が変わったとき**: 要件・デザイン・OpenAPI・装置モデル・対応表・ケースのどれかを直したら、P2 の DoR から流し直します。
デザイナーが HTML を差し替えたときは、skill `device-gui-design-ui-ids` の手順 B で ID を付け直し、対応表との食い違いを `angular-bindings-check` で出してから決めます。
対応表が変わると観点の ID も変わることがあります。`angular-binding-tests --specs` が、もう無い観点を名乗るテストを警告で示します。AI-DLC では、変更した入力を伝えて、該当する段に戻ります（人は任意の段に戻れます）。

---

## CI で検査を走らせ続ける

キットは `docs/device-gui/ci/device-gui-checks.sh` を置きます。OpenAPI・デザインの ID・対応表の双方向の網羅・受け入れケース・装置モデル・テストの観点の 6 つを順に走らせ、
どれか 1 つでもエラーなら終了コード 1 にします（まだ無い入力の段は飛ばす）。GitHub Actions の例 `device-gui-checks.yml` を `.github/workflows/` に写し、AI-DLC の導入の段を埋めて使います。

| いつから | 走らせ方 |
| --- | --- |
| P2 の後（入力が揃った） | `DEVICE_GUI_SPECS= bash docs/device-gui/ci/device-gui-checks.sh`（スペックはまだ無いので観点の照合は受け入れケースだけ） |
| P7 の後（単体テスト・E2E がある） | `bash docs/device-gui/ci/device-gui-checks.sh`（既定で `src` と `e2e` のスペックを照合。`acceptance/` を使うなら `DEVICE_GUI_SPECS="src acceptance"`） |

CI が止めるもの: 押せるのに ID の無い要素、対応の無いボタン・入力、どの要素からも呼ばれない操作、状態条件や確認ダイアログの欠けた安全操作、
条件の付いた非常停止、残っている `x-review`、テストのどこにも無い安全の観点。

---

**次のステップ**: [04. Angular 12 での書き方](04-angular12.ja.md)
