# キット: 対象リポジトリへ入れる skills・依頼文・雛形

[← 手順書の目次へ](../README.ja.md)

装置制御 GUI を AI と開発するときに、**対象の Angular リポジトリへ入れて使うもの**一式です。`install.sh` で入れます。

```text
kit/
├── install.sh          対象リポジトリへ置く（既存は上書きしない）
├── skills/             13 個の skills（device-gui-*/SKILL.md）
├── prompts/            工程 P0〜P9 と随時（R-*）の依頼文 13 本（README.md を含む）
└── templates/          人が用意するインプットの雛形 → 対象の docs/device-gui/ へ
```

## 入れ方

```bash
# まず何が置かれるかを見る
bash <aidlc-fork>/docs/angular/device-gui/kit/install.sh /path/to/your-device-gui --host claude --dry-run
# 置く
bash <aidlc-fork>/docs/angular/device-gui/kit/install.sh /path/to/your-device-gui --host claude
```

| オプション | 意味 |
| --- | --- |
| `--host <名前>[,<名前>…]` | skills を置くホスト。`claude`（既定）・`copilot`・`kiro`・`codex`・`cursor`・`opencode`、または `all`。置き場所は [06 §2](../06-skills-and-prompts.ja.md#install-per-host) |
| `--skills-dir <dir>` | skills を対象の中の任意の場所に置く（`/` で始まる・`..` を含む場所と、`src/`・`aidlc/`・`node_modules/`・`docs/device-gui/` の下は拒否） |
| `--dry-run` | 何を置くかを表示するだけ |
| `--force` | 既にあるファイルも上書きする（キットを更新したとき。差分を見てから） |

終了コードは 0 成功 / 1 失敗 / 2 使い方の誤り。対象の `src/`・`package.json`・`angular.json`・`aidlc/` には触れません。置き場所がシンボリックリンクで対象の外へつながっているときは、そのファイルを置かずに `refuse` と出し、終了コード 1 にします。

## 置かれる場所

| キット | 対象リポジトリ | 次にすること |
| --- | --- | --- |
| `skills/device-gui-*/` | `.claude/skills/device-gui-*/` など（ホストによる） | コミットする。ホストの skills 一覧に出ることを確かめる |
| `prompts/*.md` | `docs/device-gui/prompts/` | 工程ごとに `<...>` を埋めて貼る |
| `templates/README.md` | `docs/device-gui/README.md` | 入力の一覧に担当者を書く。準備完了（DoR）の記録に使う |
| `templates/requirements/REQ-TEMPLATE.md` | `docs/device-gui/requirements/` | コピーして `REQ-<領域>-<名前>.md` を書く（I-01） |
| `templates/design/README.md` | `docs/device-gui/design/` | デザイン HTML/CSS を置く（I-02）。`data-ui-id` は skill `device-gui-design-ui-ids` と `aidlc angular-ui-ids` で付け、差し替えのときは記録 `<screen>.ui-ids.yaml` から付け直す |
| `templates/api/README.md`・`api/examples/README.md`・`api/sources/README.md` | `docs/device-gui/api/` | OpenAPI（I-03）と実機の応答サンプル（I-07）を置く。OpenAPI が無ければ元データを `sources/` に置き、skill `device-gui-openapi-draft` にたたき台を作らせる |
| `templates/device/device-model.yaml` | `docs/device-gui/device/` | 装置担当が埋める（I-04）。**埋めるまで検査はわざと失敗する** |
| `templates/device/panel-constraints.md` | `docs/device-gui/device/` | 画面・操作環境の制約を書く（I-05） |
| `templates/tests/acceptance-cases.md` | `docs/device-gui/tests/` | テスト担当が観点・条件・項目を書く（I-06） |
| `templates/bindings/README.md`・`ui-bindings.template.yaml` | `docs/device-gui/bindings/` | 画面と API の対応表（I-10）を置く。skill `device-gui-bindings-draft` にたたき台を作らせ、人が `x-review` に答えて確定する |
| `templates/ci/device-gui-checks.sh`・`.yml`・`README.md` | `docs/device-gui/ci/` | すべての検査を順に走らせる。`.yml` は `.github/workflows/` に写して AI-DLC の導入の段を埋める |
| `templates/project-memory.md` | `docs/device-gui/project-memory.md` | 埋めてから `aidlc/spaces/<space>/memory/project.md` に写す（I-08） |

各インプットの中身と書き方は [02. インプットの定義と配置](../02-inputs.ja.md)、書き終えた形は [実例](../example/README.ja.md) を見てください。

## skills と依頼文

一覧・使う場面・ホスト別の呼び出し方は [06. skills と prompts](../06-skills-and-prompts.ja.md) にあります。工程の流れは [03. 工程別の手順](../03-workflow.ja.md) です。

## キットを直すとき

- skills と依頼文は日本語で書き、AI-DLC の段の名前（`functional-design` など）・コマンド名・ファイル名はそのまま書きます。
- skills の先頭の `name` はフォルダ名と同じにし、`description` には「いつ使うか」を英語で具体的に書きます（ホストはこれを見て読み込むかを決める）。
- 雛形の `device-model.yaml` は、`<...>` が残っている間 `angular-device-check` がエラーを出すように作ってあります。埋め忘れを検査で止めるためです。この性質を崩さないでください。
- 実例（`../example/`）と食い違わないようにします。実例は `plugins/angular/tests/plugin.test.ts` の材料で、食い違うとテストが落ちます。
