# 実装計画: 画面要素と API の対応表を正本にし、ID の自動付与・双方向の網羅・テスト観点の生成までつなぐ

## 目的

装置制御 GUI では、デザイン HTML のどの要素がどの API 操作を呼び、どの項目を表示し、どの装置状態で押せ、確認ダイアログが要るかを、
人が確かめられる 1 か所に置きたい。いまは AI が P5 で `frontend-components.md` の `## UI Bindings` に書くだけで、人が事前に確定する入力になっていない。
またデザイナーの HTML には `data-ui-id` が付いていないことが多く、差し替えのたびに付け直しが要る。

## 方針（推奨案: 1 を正本に、2・4・5・6 を組み合わせる）

1. **対応表ファイルを正本にする**（新しい入力 I-10）: `docs/device-gui/bindings/<screen>.ui-bindings.yaml`。
   書式は既存の UI Bindings と同じ（`screens.<id>.elements.<ui-id>` の `on.press.call`・`source.path`・`enabledWhen`・`confirm`）。
   `frontend-components.md` の `## UI Bindings` は、yaml の中身を写さず `bindingsFile: <path>` で指す（二重の正本を作らない）。
   `angular-bindings-check`・`angular-device-check`・ゲートのセンサーは、指す先を読む。
2. **HTML には `data-ui-id` だけ**を付ける。新しいコマンド `aidlc angular-ui-ids <html>`（依存なしの開始タグの走査。書式を崩さず属性だけを差し込む）:
   - 検査: 押せる要素（button・input・select・textarea・a[href]・role・onclick など）に ID が無い、ID の重複 → エラー。
     繰り返す行の 2 行目以降と `data-ui-ignore="<理由>"` は除く。
   - `--list`（全要素に番号）、`--assign <番号>=<id>`・`--ignore <番号>=<理由>`（属性だけを足す。`--write` / `--out`）。
   - `--record <map>`: 要素の手がかり（タグ・文言・クラス・属性・親の文言・順番）を `<screen>.ui-ids.yaml` に記録。
   - `--apply <map>`: デザイナーが差し替えた HTML に、手がかりの一致度で ID を付け直す。曖昧・見つからない・食い違いは付けずに報告。
   - skill `device-gui-design-ui-ids` を、この道具で付ける・付け直す手順に書き換える（名前を付けるのは AI、確定は人）。
   - `angular-bindings-check` の Level 3 も、ID の無い押せる要素をエラーにする。
3. **AI のたたき台と人の確定**（4）: 新しい skill `device-gui-bindings-draft`（P2）。HTML・OpenAPI・装置モデル・要件から対応表を作り、
   根拠に `x-draft-source`、決まっていない箇所に `x-review` を付ける（OpenAPI のたたき台と同じ印）。
   `angular-bindings-check` は `x-review` が残っていればエラーにし、`--review <out.md>` で答えの表を書く（`angular-device-check` も同じ）。
   skill `device-gui-bindings`（P5）は、確定した対応表を使い、変えたいときは質問にする形に改める。
4. **双方向の網羅を CI で**（5）:
   - `angular-bindings-check --coverage`: 渡した対応表すべてで、どの要素からも呼ばれない操作をエラーにする（`x-ui-binding: shared` と、
     表の `unbound: { <operationId>: <理由> }` は除く）。ボタンの `on` が無い、入力の `bind` が無いもエラー。複数の対応表を一度に受ける。
   - `angular-device-check`: 画面から呼ばれないコマンド（`ui: none` 以外）を警告からエラーに。状態条件・確認ダイアログの欠けは従来どおりエラー。
   - 雛形 `templates/ci/device-gui-checks.sh`（すべての検査を順に走らせる）と GitHub Actions の例。
5. **対応表からテストの観点を生成**（6）: 新しいコマンド `aidlc angular-binding-tests <bindings>... [--model] [--cases] [--specs <dir>] [--out <dir>]`。
   押すと送る・許されない装置状態では送らない・インターロック・通信途絶・送信中・確認の実行とキャンセル・エラーの種類・表示・非常停止は常に送る、
   を `BT-<ui-id>-<観点>` の ID で `binding-tests.md` / `.json` に書く（コンポーネントテスト・E2E の区別付き）。
   受け入れケース（ui-id・期待リクエスト・「は送信されない」・装置状態）と、スペックの題名の `BT-*` に照合し、
   安全に関わる観点がどちらにも無ければエラー（`--specs` を渡したとき）。skill `device-gui-test-first`・`device-gui-e2e` をこれにつなぐ。
6. **手順書・キット・実例**: 02（I-10）・03（P2・P5・P6・P7・CI）・06・07、依頼文 P2/P5/P6/P7、雛形（`bindings/`・`ci/`・`design/` の README）、
   `install.sh` の案内、実例（対応表ファイル・ID の記録・ID の無い差し替え HTML・対応表のたたき台・生成した観点）、
   プラグインの README・`plugin.json`（版 0.8.0）・ADOPTION・`04-commands-and-checks.ja.md`。

## 変更しないもの

`core/`・`harness/`。`frontend-components.md` に yaml を直接書く従来の書き方も読める（`bindingsFile` は任意）。

## 確かめ方

`bun test plugins/angular/tests/plugin.test.ts`（ID の付け直し、対応表の印、網羅、観点の生成と照合）、`bun scripts/package.ts --check`、
`bun run typecheck`、`bunx biome check plugins/angular`、別コンテキストの反証レビュー。
