# P7 コード生成（code-generation）

## 計画

```text
code-generation の計画では、skill device-gui-angular12-impl に従ってください。
- Change Impact Map の Reuse には P1 で承認した流用カタログの部品を、Append-only には <ルート定義・モジュール登録・メニュー> を入れてください。
- Angular 12 です。standalone・inject()・signals・@if・input() は使えません。NgModule・コンストラクタ注入・RxJS と async パイプ・*ngIf を使ってください。
- 実装順は モデル → API サービス → 装置状態ストア（ポーリングと鮮度）→ 画面部品（テンプレート・スタイル・vm$）→ 配線（追記）→ 単体テスト です。
- 版を上げる変更、Reuse のファイルの変更、Append-only の行の削除・並べ替えは計画に入れないでください。
```

## 実装

```text
承認した計画どおりに実装してください。ファイルの塊ごとに、アプリ用 Node で ng build・lint・ng test --watch=false --code-coverage を緑まで回してください。
UI Bindings の全 ui-id を data-ui-id でテンプレートに付けてください。非常停止には disabled も確認も付けないでください。非常停止の失敗・遅延の文言は、アプリ共通の知らせに出し、画面を移っても残してください。
単体テストは、P6 で作ったテストの観点 binding-tests.md の component・both の観点を 1 観点 1 つの it() にし、題名を観点の ID（BT-…）から始めてください。
書いたら次を実行し、エラー（安全の観点がケースにもスペックにも無い・境界違反）を 0 にしてください。
aidlc angular-binding-tests docs/device-gui/bindings/*.ui-bindings.yaml --model docs/device-gui/device/device-model.yaml --cases <record>/construction/build-and-test/angular-acceptance-cases.json --specs src --specs <acceptance/>
aidlc angular-boundary-check --base <P7 を始める前のコミット>
実装が終わったら、skill device-gui-review の反証レビューを、別のコンテキスト（サブエージェント）に差分と正本だけを渡して依頼し、指摘を直してください。
P6 の E2E も実行して、結果を報告してください。
```
