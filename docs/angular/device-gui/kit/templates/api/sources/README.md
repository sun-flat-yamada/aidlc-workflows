# OpenAPI のたたき台の元データ

REST API 仕様（OpenAPI）がまだ無いとき、AI にたたき台を作らせる元データを置きます（skill `device-gui-openapi-draft`）。
形は問いません。分かる範囲で、ありのまま置いてください。空欄や「？」は残したままでかまいません（AI は推測で埋めず、質問にします）。

| 置くもの | 例 | 書いてあると良いこと |
| --- | --- | --- |
| コマンド・API の一覧 | `command-list.md`・`.csv`・`.xlsx` | メソッドとパス、送るもの、返るもの、断られるとき（ステータスと `code`）、範囲・単位 |
| 装置の取扱説明書・通信仕様の抜粋 | `manual-excerpt.md` | 状態の一覧、操作できる状態、インターロック、非常停止 |
| 既存のサービスのコードの抜粋 | `<name>.service.ts.txt` | 実際に呼んでいるパスと本文の形（既存のコードの場所を伝えるだけでもよい） |
| メモ | `notes.md` | 上に無いこと、分からないこと |

実機から採った応答は、ここではなく `../examples/<operationId>-<status>.json` に置きます。

- 秘密の値（認証情報・社内のホスト名・個人名）は消してから置いてください。
- ここに置いたものは入力（I-03）ではありません。たたき台を人が確定したものが入力です。
- 実例: 手順書の `example/docs/device-gui/api/sources/` と、そこから作ったたたき台 `example/expected-outputs/openapi-draft.yaml`。
