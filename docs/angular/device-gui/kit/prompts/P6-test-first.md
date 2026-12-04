# P6 テストファースト

```text
実装の前に、受け入れケースを E2E テストにします。
1. aidlc angular-cases docs/device-gui/tests/<file> --out <record>/construction/build-and-test を実行し、警告を見せてください（ケースのファイルは直さない）。
2. aidlc angular-device-check docs/device-gui/device/device-model.yaml --record <record> を実行し、エラーが 0 か確かめてください。
3. skill device-gui-e2e に従って、判断 D-03 の場所（<acceptance/>）に、1 ケース 1 テストの E2E を書いてください。
   E2E は道具用 Node、ng serve はアプリ用 Node（APP_NODE）で動かし、アプリの package.json は変えないでください。
4. 実行して、全件が「要素が無い」理由で失敗することを確かめてください（テスト自身の誤りで落ちていないこと）。
<D-04 でシミュレータを置く場合>
5. skill device-gui-simulator に従って tools/device-sim/ と proxy.conf.device-sim.json を作ってください。アプリの package.json は変えないでください。
```
