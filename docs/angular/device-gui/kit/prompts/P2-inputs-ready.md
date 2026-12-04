# P2 入力の準備完了（Gate 0）

## 2-2 デザインに data-ui-id を付ける

```text
skill device-gui-design-ui-ids に従って、docs/device-gui/design/<screen>.html に data-ui-id を付ける案を出してください。
aidlc angular-ui-ids で要素の番号と、ID の無い押せる要素を確かめ、名前の表（番号・ui-id・要素・関係するコマンド）を見せてください。
要件 docs/device-gui/requirements/<REQ>.md と装置モデル docs/device-gui/device/device-model.yaml（あれば）から、
画面にあるべきなのに HTML に無い要素も質問として挙げてください。HTML は手で書き換えず、承認の後に --assign と --write で付け、
--record docs/device-gui/design/<screen>.ui-ids.yaml で記録してください。
```

### デザイナーが HTML を差し替えたとき

```text
skill device-gui-design-ui-ids の手順 B に従って、新しい docs/device-gui/design/<screen>.html に、
記録 docs/device-gui/design/<screen>.ui-ids.yaml から data-ui-id を付け直す案を見せてください（まだ書き込まない）。
曖昧なもの・見つからないもの・新しく足された押せる要素は、候補と名前の案を表にして質問してください。
承認の後に書き込み、記録を取り直し、対応表との食い違いを angular-bindings-check で一覧にしてください。
```

## 2-3b OpenAPI のたたき台を作る（OpenAPI がまだ無いとき）

```text
skill device-gui-openapi-draft に従って、REST API 仕様（OpenAPI 3.0）のたたき台を docs/device-gui/api/<device>-api.openapi.yaml に作ってください。
元データ: <ここに指定する。例: docs/device-gui/api/sources/ のコマンド一覧とメモ、src/app/<既存のサービス>.service.ts、
docs/device-gui/api/examples/ の実機の応答、docs/device-gui/design/<screen>.html>
元データに無いことは推測で書かず、x-review の印を付けて質問にしてください。安全に関わるもの（装置状態・断られ方・非常停止・範囲）は safety: true にしてください。
各操作に x-draft-source で根拠を付けてください。
書いたら aidlc angular-openapi-check <ファイル> --review docs/device-gui/api/openapi-review.md を実行し、
x-review 以外のエラーを 0 にしてから、決めてほしいことの表を見せてください。
```

答えを返すときは、`openapi-review.md` の「Answer」欄に書いて渡すか、チャットで番号ごとに答えます。

答えを書いた `openapi-review.md` は、答えた人と日付を添えてコミットしておきます（誰が何を決めたかの記録。検査をやり直すと表は書き直されます）。

```text
openapi-review.md の答えを反映して、docs/device-gui/api/<device>-api.openapi.yaml を直してください。
反映した項目の x-review だけを消し、答えが無い項目は残してください。直したら angular-openapi-check をやり直してください。
```

## 2-4 OpenAPI の点検

```text
skill device-gui-openapi-review に従って、docs/device-gui/api/<file>.openapi.yaml を点検してください。
実機の応答サンプル docs/device-gui/api/examples/ と装置モデルがあれば突き合わせてください。OpenAPI は直さず、質問の表で返してください。
安全に関わるものを先頭に並べてください。
```

## 2-6 装置モデルの下書き

```text
skill device-gui-device-model に従って、docs/device-gui/device/device-model.yaml の下書きを作ってください。
資料: 要件 docs/device-gui/requirements/、OpenAPI docs/device-gui/api/、装置の知識 aidlc/spaces/<space>/knowledge/device/、P1 の codekb。
根拠の無い値（許す状態・安全制約・文言・時間）は推測で埋めず UNKNOWN にして質問してください。各値の根拠を YAML のコメントに書いてください。
```

## 2-7 受け入れケースの下書き

```text
skill device-gui-test-first に従って、docs/device-gui/tests/acceptance-cases.md の下書きを作ってください。
すべての SAF-* を、それを確かめる項目の要求 ID で確かめ、「押せない」「送信されない」の否定のケースを入れてください。
書いたら aidlc angular-cases と aidlc angular-device-check --cases で警告とエラーを 0 にしてから見せてください。
```

## 2-7b 画面と API の対応表のたたき台（I-10）

```text
skill device-gui-bindings-draft に従って、docs/device-gui/bindings/<screen>.ui-bindings.yaml に画面と API の対応表のたたき台を作ってください。
元: デザイン docs/device-gui/design/<screen>.html（data-ui-id 付き）・.css、OpenAPI docs/device-gui/api/<file>.openapi.yaml、
装置モデル docs/device-gui/device/device-model.yaml、要件 docs/device-gui/requirements/<REQ>.md。
装置モデルの allowedIn・confirm・priority・safety は enabledWhen・confirm・transition に写し、非常停止には何も付けないでください。
元に無いこと（文言・見た目・押せる条件の細部）は推測で書かず、x-review の印を付けて質問にしてください。安全に関わるものは safety: true。
各要素に x-draft-source で根拠を付けてください。書いたら次を実行し、x-review 以外のエラーを 0 にしてから、決めてほしいことの表を見せてください。
aidlc angular-bindings-check docs/device-gui/bindings/<screen>.ui-bindings.yaml --review docs/device-gui/bindings/bindings-review.md
aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings docs/device-gui/bindings/<screen>.ui-bindings.yaml
```

答えは `bindings-review.md` の「Answer」欄に書き、答えた人と日付を添えてコミットしてから渡します。

```text
bindings-review.md の答えを反映して、docs/device-gui/bindings/<screen>.ui-bindings.yaml を直してください。
反映した項目の x-review だけを消し、答えが無い項目は残してください。全部消えたら
aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage をエラー 0 にしてください。
```

## 2-8 準備完了の点検

```text
skill device-gui-inputs-ready に従って、docs/device-gui/ の入力が準備完了（DoR）か点検してください。
何も直さず、足りないものと質問を表で返してください。機械の検査の結果も添えてください。
```
