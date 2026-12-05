# P8 受け入れ（build-and-test）

```text
build-and-test に進みます。P6 で書いた E2E（<acceptance/>）を最終ゲートとして実行してください。
- ng serve はアプリ用 Node（APP_NODE）、E2E は道具用 Node で動かしてください。
- 失敗は skill device-gui-e2e の分類（B / D / A / R / T / E）で分け、その場所だけを最小に直してください。期待値・ケース・ケースの JSON は変えないでください。
- 同じケースが 3 ラウンド直らなければ止めて、分類と根拠を添えて私に出してください。
- E2E は --reporter=list,json（PLAYWRIGHT_JSON_OUTPUT_NAME でファイル名）で動かし、終わったら angular-acceptance-results.json の report にそのファイルを書き、次を実行して結果を添えてください。
  aidlc angular-device-check docs/device-gui/device/device-model.yaml --record <record> --matrix <record>/construction/build-and-test/safety-matrix.md
- 最終ゲートの前に skill device-gui-review の反証レビューをもう一度、別のコンテキストで行ってください。
```
