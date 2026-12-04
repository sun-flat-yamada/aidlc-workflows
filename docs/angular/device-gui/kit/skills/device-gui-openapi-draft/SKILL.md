---
name: device-gui-openapi-draft
description: Use when a device-control GUI has no OpenAPI yet (or only part of one) and the person gives data to start from (device command lists, tables, memos, existing Angular services, screen actions in the design HTML, captured device responses), to draft an OpenAPI 3.0 document under docs/device-gui/api/ that records where each part came from (x-draft-source), marks every undecided point for human review (x-review) instead of guessing, and is checked with aidlc angular-openapi-check.
---

# device-gui-openapi-draft: 渡されたデータから OpenAPI のたたき台を作る

## いつ使うか

- 工程 P2（入力の準備）。I-03 の OpenAPI がまだ無い、または一部しか無いとき。
- 人が「この資料から API 仕様のたたき台を作って」と言ったとき。元データの場所はその人が指定する（指定が無ければ `docs/device-gui/api/sources/`）。
- 装置の API が変わり、元データが更新されたとき（既存のたたき台に足す）。

**これは下書きです。** 人（装置の実際を知る API 担当・装置担当）が `x-review` に答え、印をすべて消して初めて I-03 の入力になります。
すでに確定した OpenAPI があるときは、それを書き換えません（点検は skill `device-gui-openapi-review`）。

## 元データ（人が指定するもの）

形は問いません。読める範囲で全部使い、どれも見つからなければ作らずに止まって聞きます。

| 元データ | 例 | 取れること |
| --- | --- | --- |
| コマンド・API の一覧 | `sources/*.md`・`.csv`・`.xlsx`、装置の取扱説明書の抜粋 | パス・メソッド・送るもの・返るもの・断られるとき |
| 既存の Angular のサービス | `src/app/**/*.service.ts`、`sources/*.ts.txt` | 実際に呼んでいるパス・本文の形・型 |
| 実機の応答 | `docs/device-gui/api/examples/<operationId>-<status>.json` | 応答の項目・型・値の例・エラーの `code` |
| 画面のアクション | `docs/device-gui/design/*.html` の `data-ui-id` と文言 | どの操作が要るか（API の存在の根拠にはしない） |
| 要件 | `docs/device-gui/requirements/*.md` | 範囲・単位・状態の名前 |
| メモ・会話 | 人が貼った文、チャット | 上の補足 |

既存のコードは参照するだけで変えません。

## 手順

1. **元データを一覧にする**: 読んだファイルと、読めなかったファイル（形式が分からない、壊れている）を書き出す。
2. **操作を洗い出す**: 元データに出てくる呼び出しを、メソッドとパスで 1 つにまとめる。同じ操作が複数の資料に出てきたら、食い違いを `x-review` にする。
   - `operationId` は「動詞 + 対象」の lowerCamelCase（`startRun`・`getDeviceStatus`・`putSetpoint`）。既存のサービスのメソッド名があっても、それに引きずられず意味で付ける。
   - 装置を変える操作（POST / PUT / PATCH / DELETE）と、読む操作（GET）を分ける。
3. **応答とエラーを書く**:
   - 受け付けただけで返るコマンドは、元データにそう書かれていれば `202` と受付の応答。書かれていなければ `x-review`（「受付か完了か」は画面の作りを変える）。
   - 元データにある断られ方（ステータスと `code`）を全部書く。エラー本文は共通の形（`code`・`message`、必要なら `fieldErrors`）を `components.schemas` に 1 つ置き、`$ref` で使う。
   - **元データに断られ方が無いコマンドにエラーを足さない。** 代わりに `x-review` で「断られる応答はあるか」と聞く。
4. **値を書く**: 型・必須・列挙・範囲（`minimum`・`maximum`・`multipleOf`）・単位（`description`）。元データに無い範囲・列挙・単位は書かずに `x-review`。
   応答の例にある値だけから列挙を作ったときは、列挙を書いたうえで「この一覧で全部か」を `x-review` にする。
5. **根拠を付ける**: 各操作と、元データから作った各スキーマ・応答に `x-draft-source`（ファイル名と、表の行・関数名などの位置）を付ける。
   YAML では `x-draft-source` と `x-review` の文字列を必ず引用符で囲む（引用符が無いと ` #` から後がコメントになり、印が空になる。空の印も検査ではエラーとして残る）。
6. **決めることに印を付ける**: 下の「印の付け方」。安全に関わるもの（装置状態・インターロック・非常停止・断られ方・範囲）は `safety: true`。
7. **検査する**:
   ```bash
   aidlc angular-openapi-check docs/device-gui/api/<device>-api.openapi.yaml --review docs/device-gui/api/openapi-review.md
   ```
   - `x-review` 以外のエラー（`operationId` が無い・重複、`paths` が無い、パースできない）は 0 にする。
   - `x-review` の数だけエラーが出るのは正しい（下書きが確定扱いされないため）。
   - 警告は直すか、直せないものを `x-review` にする。
8. **人に出す**: 下の「出力」の形で止まる。
9. **答えを反映する**: 人が `openapi-review.md` の「Answer」欄に答えたら、まずその表を答えた人の名前と日付を添えてコミットするよう頼む（誰が何を決めたかの記録になる。検査をやり直すと表は書き直される）。
   チャットで答えを受け取ったときは、答えを表に写してから同じようにする。そのうえで文書を直し、**答えのある項目の `x-review` だけ**を消して 7 をやり直す。
   全部消えたら、確定は人が `docs/device-gui/README.md` の入力の一覧に記録する。

## 印の付け方

```yaml
paths:
  /device/run/start:
    post:
      operationId: startRun
      x-draft-source: "sources/command-list.md #3、src/app/legacy/device.service.ts start()"
      responses:
        "202": { $ref: "#/components/responses/Accepted" }
        "409": { $ref: "#/components/responses/Conflict" }
      x-review:
        question: "扉が開いているとき以外に、運転開始が 409 になる装置状態はどれか"
        options: [待機中以外はすべて 409, 一覧を装置担当に確認]
        safety: true
        owner: 装置担当
```

- `x-review` は、問題の場所にいちばん近い要素に付ける（操作・応答・スキーマ・項目）。1 つの要素に 1 つ。文字列 1 つでもよい（`x-review: "API の版は何か"`）。
- `question` は、装置の実際を知る人が 1 回で答えられる形で書く。分かっていること（元データのどこに何があるか）を添える。
- `options` は候補があるときだけ。候補の中から AI が選んで本文に書かない。
- 推測で値を入れたまま印だけ付けることはしない。値が無ければ、その項目を省くか、型だけ書いて印を付ける。
  OpenAPI が必須とする値（`info.version` など）が元データに無いときは `"未確定"` と書いて印を付ける。
  応答の本文の形が分からないときは、本文（`content`）を書かずに `description` と印だけにする。
- 「どの操作に付くか分からない」応答（処理中の 503 など）は、`components.responses` に置くだけにして、どの操作にも付けない。

## 出力

1. `docs/device-gui/api/<device>-api.openapi.yaml`（たたき台）
2. `docs/device-gui/api/openapi-review.md`（`--review` が書く、人が答える表。安全に関わるものが先頭）
3. チャットへの報告:

```markdown
## OpenAPI たたき台 <ファイル> <日付>

- 読んだ元データ: …（読めなかったもの: …）
- 操作: 9（GET 2、装置を変える操作 7）
- 決めてほしいこと: 10 件（安全に関わる 4 件）→ openapi-review.md
- 検査: aidlc angular-openapi-check のエラーは x-review の 10 件だけ、警告 2 件（…）
```

## 守ること

- 元データに無いことを書かない。もっともらしい既定値（`400`・`404`・`500` の決まり文句、`limit`・`offset`、認証）を足さない。
- 非常停止・インターロック・装置状態の一覧は、元データにはっきり書かれていても、それが全部かを `x-review`（`safety: true`）で確かめる。
- 確定した OpenAPI・装置モデル・要件を書き換えない。食い違いは `x-review` にする。
- 確定の判断（`x-review` を消す）を AI だけでしない。消すのは人の答えを文書に反映したときだけで、答えた人と日付を報告に書く。
- 秘密の値（認証情報・社内のホスト名・個人名）が元データにあっても、たたき台に写さない。

## 次の工程

- 確定した OpenAPI は、skill `device-gui-openapi-review` で点検し（P2・P4）、装置モデルの下書き（skill `device-gui-device-model`）の元にする。
- `aidlc angular-device-check` は、装置モデルの `apiSpecs` に `x-review` が残っていてもエラーにする。
