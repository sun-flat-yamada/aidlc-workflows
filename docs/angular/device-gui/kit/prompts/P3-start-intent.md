# P3 要件（requirements-analysis）

P1 と同じ作業の続きなら、段を進めるときに次を伝えます。新しく始める場合は先頭に `/aidlc` を付けます。

```text
要件定義に進みます。入力はすべて人が確定したものです（docs/device-gui/README.md の DoR 記録を参照）。

- 要件: docs/device-gui/requirements/<REQ>.md
- デザイン: docs/device-gui/design/<screen>.html（確定済み。refined-mockups では作り直さず、これを正本として参照してください）
- OpenAPI: docs/device-gui/api/<file>.openapi.yaml
- 装置モデル: docs/device-gui/device/device-model.yaml（装置の状態・コマンド・安全制約 SAF-*・エラー表・時間の正本）
- 画面・操作環境の制約: docs/device-gui/device/panel-constraints.md
- 画面と API の対応表: docs/device-gui/bindings/<screen>.ui-bindings.yaml（確定済み。要素・操作・確認・状態条件の正本）
- 受け入れケース: docs/device-gui/tests/<file>（確定済み。変更しないでください）

requirements.md には要件 ID（FR-*・NFR-*・AC-*）と SAF-* をそのまま使い、新しい ID を作らないでください。
各要件に関係する SAF-* を書いてください。資料同士の食い違いは質問してください。
この工程で使わない段（<飛ばす段の一覧>）は飛ばします。
```
