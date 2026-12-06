# 06. skills と prompts

[← 手順書の目次へ](README.ja.md)

キット（[kit/](kit/README.ja.md)）に入っている skills と依頼文（prompts）の一覧、ホスト別の入れ方、どの工程で何を使うかをまとめます。

- **skills** は、AI が「この場面ではこうする」を自分で読み込む手順書です（`SKILL.md`。先頭の `description` を見て、ホストが場面に合わせて読み込む）。
  AI-DLC の段や `angular` プラグインの規約を置き換えるものではなく、**装置制御と Angular 12 に固有の部分を足す**ものです。
- **prompts** は、人がチャットに貼る依頼文です。工程の入口で、何を読み、何を作り、どこで止まるかを AI に伝えます。skills を名前で呼び出す文も含みます。

---

## 1. skills の一覧

| skill | 工程 | AI-DLC の段 | 何をするか | 作るもの・出すもの | 人が確かめること |
| --- | --- | --- | --- | --- | --- |
| `device-gui-as-is` | P1 | `reverse-engineering` | 新しい画面が流用すべき既存の部品（API の包み・HTTP インターセプタ・ポーリング・確認ダイアログ・エラー表示・ルーティング・メニュー）を `path:line` 付きで探し、Reuse / Append-only の境界の候補を出す | codekb の流用カタログ、境界の候補 | 境界の候補（承認すると P7 の Change Impact Map の元になる） |
| `device-gui-inputs-ready` | P2 | （Gate 0） | I-01〜I-10 を点検し、足りないもの・食い違い・検査の結果を表にする | 準備完了（DoR）の点検表 | 指摘への回答。入力は人が直す |
| `device-gui-design-ui-ids` | P2 | — | デザイン HTML に `data-ui-id` を付ける（操作・表示・ダイアログ・バナー・繰り返しの代表）。デザイナーが HTML を差し替えたら、記録から付け直す。属性は `aidlc angular-ui-ids` が足す | 名前の表、`data-ui-id` を足した HTML、記録 `design/<screen>.ui-ids.yaml` | ID の名前、曖昧な付け直しの選択、新しい要素の名前 |
| `device-gui-openapi-draft` | P2 | — | OpenAPI がまだ無いとき、人が指定した元データ（コマンド一覧・表・メモ・既存のサービス・実機の応答・デザイン）から OpenAPI 3.0 の**たたき台**を作る。根拠は `x-draft-source`、決めることは `x-review` に残し、推測で埋めない | `api/<device>-api.openapi.yaml`（たたき台）、`api/openapi-review.md`（質問の表） | `x-review` への答え。装置担当が答え、全部消えて確定 |
| `device-gui-openapi-review` | P2・P4 | `contract-design` | OpenAPI の `operationId`・エラーのステータスと `code`・範囲・非同期の受付（202）を点検する | OpenAPI 点検表 | 指摘への回答。OpenAPI は API 担当が直す |
| `device-gui-device-model` | P2 | — | 要件・OpenAPI から装置モデル `device-model.yaml` の**下書き**を作り、`angular-device-check` を通す | 装置モデルの下書きと、決めてほしい点の一覧 | 装置担当が値を確かめ、安全の責任者が `safety` を承認 |
| `device-gui-test-first` | P2 | — | 要件と装置モデルから、受け入れケース（観点・条件・項目）の**下書き**を作る | `tests/acceptance-cases.md` の下書き | テスト担当が直して確定する。確定後は AI は変えない |
| `device-gui-bindings-draft` | P2 | — | デザイン・OpenAPI・装置モデル・要件から、画面と API の対応表（I-10）の**たたき台**を作る。根拠は `x-draft-source`、決めることは `x-review` | `bindings/<screen>.ui-bindings.yaml`（たたき台）、`bindings/bindings-review.md`（質問の表） | `x-review` への答え。安全の責任者が確認ダイアログと状態条件を確かめる |
| `device-gui-bindings` | P5 | `functional-design` | `## UI Bindings` を I-10 の対応表に向け（`bindingsFile:`）、部品・Messages・Assumptions を書き、`angular-bindings-check` と `angular-device-check` をエラー 0 で通す（対応表が無いプロジェクトでは表を直接書く） | `frontend-components.md`、`binding-matrix.md`、`safety-matrix.md` | 2 つの追跡表で、状態・安全制約の写し方 |
| `device-gui-e2e` | P6・P8 | `build-and-test` | 受け入れケースを 1 ケース 1 テストの Playwright にし、装置の REST を差し替え、別の Node で動かす。対応表の観点のうちケースが覆わない E2E の安全の観点も 1 観点 1 テストにする | `acceptance/` の E2E、結果の JSON | 3 ラウンドで止まった失敗の判断 |
| `device-gui-angular12-impl` | P7 | `code-generation` | Change Impact Map を作り、Angular 12 の書き方で実装し、build → lint → unit を緑にする。単体テストは対応表の観点（`BT-…`）を 1 観点 1 つの `it()` にする | 計画、コード、単体テスト | 計画（境界）と差分 |
| `device-gui-review` | P7・P8 | — | 書いた本人と**別のコンテキスト**で、差分が安全制約・UI Bindings・Angular 12・境界・ケースに反することを示そうとする | `file:line` 付きの指摘表 | 重大・高の指摘が片付いたこと |
| `device-gui-simulator` | P6〜P9 | — | 装置モデルどおりに動くシミュレータ（Node の標準ライブラリだけ）と、実機確認の記録表を作る | `tools/device-sim/`、`proxy.conf.device-sim.json`、`docs/device-gui/hil-check.md` | 実機確認の結果欄（AI は埋めない） |

**下書きの skill**（`device-gui-openapi-draft`・`device-gui-device-model`・`device-gui-test-first`・`device-gui-design-ui-ids`・`device-gui-bindings-draft`）は、人が決めるべき入力の**たたき台**を作るだけです。
人が確かめて確定するまでは入力として扱いません（[02. インプット §2](02-inputs.ja.md#inputs-list) の持ち主の表）。

### skills が前提にするもの

- `angular` プラグインが有効な AI-DLC（`aidlc angular-env`・`angular-cases`・`angular-bindings-check`・`angular-device-check`・`angular-openapi-check`・`angular-ui-ids`・`angular-binding-tests`・`angular-boundary-check`・`angular-as-is-scan`）。無いと検査の手順を飛ばせないため、skills は止まって知らせます。
- P1 の `device-gui-as-is` は `codebase-atlas` プラグイン（`atlas-graph`・`atlas-citations`・`atlas-coverage`）と `aidlc angular-as-is-scan` を前提にします。
- 置き場所は [02. インプット §1](02-inputs.ja.md#layout) のとおり（`docs/device-gui/` と `aidlc/spaces/<space>/`）。

---

## 2. ホスト別の入れ方<a id="install-per-host"></a>

`install.sh` が skills を置く場所は、AI-DLC 本体が各ホストに skills を置く場所と同じです。

| ホスト | `--host` | skills の置き場所 | 呼び出し方の例 |
| --- | --- | --- | --- |
| Claude Code | `claude`（既定） | `.claude/skills/` | 場面に合えば自動で読み込む。明示するなら「skill `device-gui-bindings` を使って」 |
| GitHub Copilot | `copilot` | `.github/skills/` | 同上 |
| Kiro CLI / Kiro IDE | `kiro` | `.kiro/skills/` | 同上 |
| Codex CLI | `codex` | `.agents/skills/` | `$device-gui-bindings` または名前で頼む |
| Cursor | `cursor` | `.cursor/skills/` | 名前で頼む |
| opencode | `opencode` | `.aidlc/skills/`（AI-DLC の `opencode.json` が `skills.paths` に登録済み） | 名前で頼む |
| その他 | `--skills-dir <dir>` | ホストが読む場所 | skills の仕組みが無いホストでは、依頼文に「`<dir>/device-gui-bindings/SKILL.md` を読んで従って」と書く |

```bash
# 例: Claude Code と Copilot を併用するチーム
bash <aidlc-fork>/docs/angular/device-gui/kit/install.sh /path/to/your-device-gui --host claude,copilot --dry-run
bash <aidlc-fork>/docs/angular/device-gui/kit/install.sh /path/to/your-device-gui --host claude,copilot
```

- 既にあるファイルは上書きしません（`keep` と表示）。キットを更新したときは、差分を見てから `--force` で上書きします。
- skills はチームの共有物としてコミットします。プロジェクトの事情に合わせて書き換えてかまいませんが、**安全に関わる決まり**（非常停止を無効にしない・確認を飛ばさない・自動で再送しない・AI が実機確認の結果を埋めない）は消さないでください。
- 置いた skills がホストに認識されたかは、ホストの skills 一覧（Claude Code なら `/skills`）で確かめます。

---

## 3. 依頼文（prompts）の一覧

対象リポジトリの `docs/device-gui/prompts/` に置かれます。`<...>` を埋めてチャットに貼ります。

| 依頼文 | 工程 | いつ貼るか | 使う skills | AI が止まるところ |
| --- | --- | --- | --- | --- |
| `P0-setup.md` | P0 | 環境とキットを入れた直後 | — | 環境の報告（`angular-env`・`doctor`）と、判断 D-01〜D-05 の確認 |
| `P1-as-is.md` | P1 | AI-DLC を始めて最初 | `device-gui-as-is` | reverse-engineering の承認ゲート |
| `P2-inputs-ready.md` | P2 | 人が入力を揃えたと思ったとき（何度でも）。デザイナーが HTML を差し替えたとき | `device-gui-inputs-ready`・`-design-ui-ids`・`-openapi-draft`・`-openapi-review`・`-device-model`・`-test-first`・`-bindings-draft` | 点検表・名前の表・質問の表を出して止まる（入力は人が直す・決める） |
| `P3-start-intent.md` | P3 | DoR がすべて済んだとき | — | requirements-analysis の承認ゲート |
| `P4-contract.md` | P4 | 要件の承認後 | `device-gui-openapi-review` | contract-design の承認ゲート |
| `P5-functional-design.md` | P5 | 契約の承認後 | `device-gui-bindings` | 2 つの検査がエラー 0 になり、追跡表を添えて止まる |
| `P6-test-first.md` | P6 | 機能設計の承認後、実装の前 | `device-gui-e2e`（D-04 でシミュレータを置くなら `device-gui-simulator`） | テストの観点の表を作り、E2E が「要素が無い」で全件失敗することを報告して止まる |
| `P7-code-generation.md` | P7 | テストの骨組みの後 | `device-gui-angular12-impl`・`device-gui-review` | 計画ゲート（Change Impact Map）と、実装ゲート |
| `P8-acceptance.md` | P8 | 実装ゲートの後 | `device-gui-e2e`・`device-gui-review` | 最終ゲート、または 3 ラウンドで直らなかったケース |
| `P9-hil-and-release.md` | P9 | 受け入れの合格後 | `device-gui-simulator` | 実機確認の記録表を作って止まる（結果は人が書く） |
| `R-change-request.md` | 随時 | 要件・デザイン・OpenAPI・装置モデル・ケースが変わったとき | `device-gui-inputs-ready` | 戻る段を示して止まる |
| `R-escalation.md` | 随時 | 3 ラウンドで止まった、AI が迷っている、安全に関わる食い違いが見つかったとき | — | 状況の整理を出して止まる |

**依頼文と AI-DLC の関係**: AI-DLC の工程の進行（どの段が次か、承認の記録）は AI-DLC のエンジンが持ちます。依頼文はその段の中で、
**装置制御に固有の読み物と検査を足す**ためのものです。段を飛ばしたり、承認を AI に代わりにさせたりする文は書いていません。

---

## 4. 工程ごとに使うものの早見表

| 工程 | 依頼文 | skills | 検査コマンド・センサー |
| --- | --- | --- | --- |
| P0 | P0 | — | `aidlc doctor`・`aidlc angular-env`・（任意）`aidlc angular-mcp --bridge`（[01 §5](01-environment.ja.md#angular-cli-mcp-bridge)） |
| P1 | P1 | `device-gui-as-is` | `atlas-graph build/check`・`atlas-citations`・`atlas-coverage`・`angular-as-is-scan --check` |
| P2 | P2 | `device-gui-inputs-ready` ほか下書き・点検 6 つ | `angular-openapi-check <openapi> --review`・`angular-ui-ids <html>`・`angular-bindings-check <対応表> --coverage --review`・`angular-device-check <model> --bindings`・`angular-cases <ケース>`（試し変換）・CI の雛形 `device-gui-checks.sh` |
| P3 | P3 | — | AI-DLC の標準センサー |
| P4 | P4 | `device-gui-openapi-review` | `angular-device-check <model>`（契約との突き合わせ） |
| P5 | P5 | `device-gui-bindings` | `angular-bindings-check`（`--coverage`）・`angular-device-check --bindings`・センサー `angular-ui-bindings` |
| P6 | P6 | `device-gui-e2e` | `angular-cases`・`angular-device-check --cases`（全 `SAF-*` にケースがあるか）・`angular-binding-tests --cases`（観点の表） |
| P7 | P7 | `device-gui-angular12-impl`・`device-gui-review` | `ng build`・lint・`ng test`・`angular-boundary-check --base`・`angular-binding-tests --specs`（安全の観点がテストにあるか）・センサー `angular-test-integrity`・CI の雛形 |
| P8 | P8 | `device-gui-e2e`・`device-gui-review` | センサー `angular-acceptance-gate` |
| P9 | P9 | `device-gui-simulator` | 実機確認の記録表（人が署名） |

---

## 5. 自分たちの skills を足すとき

- 名前は `device-gui-<役目>`、置き場所は他の skills と同じ。先頭の `description` に「いつ使うか」を具体的に書く（ホストはこれを見て読み込むかを決める）。
- 本文は「いつ使うか」「読むもの」「手順」「守ること」「終わりの条件」の順にそろえると、ほかの skills と読み方が同じになります。
- 規約として毎回効かせたいもの（版、禁止事項、流用する部品）は skills ではなく `project.md` に書きます。skills は場面ごとの手順、`project.md` は常に効く決まりです。
- 一度起きた失敗を繰り返さないための決まりは、AI-DLC の学習の仕組み（[Rules and the Learning Loop](../../harness-engineering/05-rules-and-the-loop.md)）で `project.md` か `team.md` に入れます。

---

**次のステップ**: [07. レビューのチェックリストと困ったとき](07-checklists.ja.md)
