# P5 機能設計（units-generation → functional-design）

## units-generation

```text
Unit は判断 D-02 のとおり <1 画面 1 Unit / 分け方> にしてください。
```

## functional-design（対応表 I-10 があるとき。推奨）

```text
functional-design では skill device-gui-bindings に従ってください。画面と API の対応の正本は
docs/device-gui/bindings/<screen>.ui-bindings.yaml（P2 で確定した I-10）です。frontend-components.md の ## UI Bindings には表を写さず、
bindingsFile: docs/device-gui/bindings/<screen>.ui-bindings.yaml だけを書いてください。対応表は直さず、変えたいところは Assumptions に書いて質問してください。
- 部品の表・式の語彙・Messages・Assumptions は frontend-components.md に書いてください。部品は Angular 12 の書き方（NgModule に宣言、OnPush）で、
  P1 の流用カタログの部品（<API ラッパー>、<確認ダイアログ> など）を使う前提で書いてください。
- 書いたら次の 3 つを実行してエラーを 0 にし、2 つの表を添えてゲートに出してください。
  aidlc angular-bindings-check <frontend-components.md> --matrix <unit>/functional-design/binding-matrix.md
  aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings <frontend-components.md> --matrix <unit>/functional-design/safety-matrix.md
  aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage
```

## functional-design（対応表を使わないとき）

```text
functional-design では skill device-gui-bindings に従って、frontend-components.md に ## UI Bindings を書いてください。
- 装置の状態は device.state、通信途絶は device.stale、送信中は画面の状態 sending で表してください。
- 装置モデル docs/device-gui/device/device-model.yaml の allowedIn・confirm・priority・safety・errors をすべて写してください。
- 部品は Angular 12 の書き方（NgModule に宣言、OnPush）で、P1 の流用カタログの部品（<API ラッパー>、<確認ダイアログ> など）を使う前提で書いてください。
- 書いたら次の 2 つを実行してエラーを 0 にし、2 つの表を添えてゲートに出してください。
  aidlc angular-bindings-check <frontend-components.md> --matrix <unit>/functional-design/binding-matrix.md
  aidlc angular-device-check docs/device-gui/device/device-model.yaml --bindings <frontend-components.md> --matrix <unit>/functional-design/safety-matrix.md
- 装置モデルやデザインが間違っていると思ったら、直さずに質問してください。文言は作らないでください。
```
