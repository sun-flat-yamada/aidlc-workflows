# 実装計画: 受け入れ試験の入力をスプレッドシート以外にも広げる（テストファーストの観点・条件・項目）

## 目的

`aidlc angular-cases` は今、表の形（`.xlsx`・`.csv`・Markdown の表）しか読めない。要求仕様を書いたあとに
テストファーストで作った「テスト観点 → テスト条件 → テスト項目」は、表ではなく見出しと箇条書きの Markdown や、
JSON / YAML で書かれることが多い。これらをそのまま受け入れ試験の入力にし、表から読んだときと同じ
`angular-acceptance-cases.json` に正規化する（最終ゲートの仕組みはそのまま使う）。

## 方針

- **共通スキーマは今の `AcceptanceCase` を広げる。** 足すのは任意項目 `perspective`（観点）・`conditions`（条件）・
  `requirements`（要求 ID）の 3 つだけ。空なら JSON に出さないので、既存の xlsx / CSV / 表から出る
  `casesSha256` は変わらない（SDK と同じハッシュの互換を保つ）。
- **列名と項目名の別名表は 1 つ。** 表の見出し、Markdown のラベル（`- 期待結果:`）、JSON / YAML のキーを、
  同じ `DEFAULT_HEADER_ALIASES` と `--alias` で読む。観点・条件・要求 ID の日英の別名を足す。
- **新しく読む形**:
  - JSON（`.json`）・YAML（`.yaml` / `.yml`、Bun 標準の `Bun.YAML`。依存は足さない）: ケースの配列、
    `cases` / `items` の配列、または 観点 → 条件 → 項目 の入れ子。上位の観点名・条件・要求 ID・優先度は下のケースが受け継ぐ。
    条件を `{id, text}` で定義し、ケースから ID で参照してもよい（展開して記録する）。
  - 見出しと箇条書きの Markdown（表の無い `.md`）とテキスト（`.txt`）: `観点:` の見出しが観点、
    `ST-001 タイトル` のように ID で始まる見出し（または `テストID:` の行）がケース、`- 手順:` などのラベル付きの行と
    その下の箇条書きが項目の中身。観点の直下に書いた条件・要求 ID はその観点のケースが受け継ぐ。
  - 表のある `.md` は今までどおり表として読む（表でケースが見つからないときだけ文書として読む）。
- **テストファーストの項目は手順がまだ無いことがある。** 表の見出しの判定を「ID ＋（手順・期待結果・条件のどれか）＋もう 1 列」に緩める。
  手順の無いケースは今までどおり警告を出す（Build and Test が UI Bindings から手順を起こす）。
- ゲート（`angular-acceptance-gate`）は変えない。元ファイルの SHA-256 とケースのハッシュの再計算は、どの形でも同じに効く。

## 変更するファイル（すべて `plugins/angular/` と `docs/angular/`。`core/`・`harness/` は触らない）

- `tools/angular-cases-lib.ts`: 型と別名、`buildCase` の切り出し、`parseStructured`（JSON / YAML）・`parseMarkdownDocument`（見出し・箇条書き）。
- `tools/angular-cases.ts`: 拡張子による振り分け、使い方の文。
- `contributions/construction/build-and-test.md`・`knowledge/aidlc-quality-agent/angular-acceptance-gate-guide.md`・
  `.aidlc-plugin/plugin.json`・`README.md`・`docs/angular/02-inputs.ja.md`・`04-commands-and-checks.ja.md`・`README.ja.md`: 受け付ける形と書き方の例。
- `tests/plugin.test.ts`: 同じケースを表・JSON・YAML・Markdown 文書で書いて同じ結果になること、観点・条件の継承と参照の展開、
  既存の表のハッシュが変わらないこと、コマンドから JSON / YAML / Markdown 文書を変換してゲートが通ること。

## 検査

- `bun test plugins/angular/tests/plugin.test.ts`
- `bun tools/aidlc-plugin-validate.ts plugins/angular`（あれば）、`bun scripts/package.ts --check`、`bun run typecheck`、`bun run lint`

## PR

`plugins/angular` は `fork/custom-for-angular` にだけあるので、base は `fork/custom-for-angular`。ready で作る
（`auto-merge.yml` は `fork/custom` 向けだけを自動マージするので、こちらは人がマージする）。
