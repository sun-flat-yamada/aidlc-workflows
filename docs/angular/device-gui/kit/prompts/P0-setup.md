# P0 準備: 環境の点検

```text
この Angular 12 リポジトリで、装置制御のダッシュボード画面を AI-DLC で開発する準備をしています。
何も変更せずに、次を点検して結果を表で報告してください。

1. aidlc angular-env の出力（Angular / TypeScript / Node の版、PATH の node が範囲内か、テスト・E2E・lint の道具とコマンド、使える API）
2. Angular CLI MCP があれば list_projects の結果（それ以外の MCP ツールは Angular 12 では使わないので呼ばない）
3. aidlc doctor の結果と、aidlc --help に angular-env / angular-mcp / angular-cases / angular-bindings-check / angular-ui-ids / angular-binding-tests / angular-openapi-check / angular-device-check / angular-boundary-check / angular-as-is-scan / atlas-graph があるか
4. graphify --version（無ければ無いと書く）
5. docs/device-gui/ に置いた入力の有無（README.md の一覧に従う）
6. aidlc/spaces/<space>/memory/project.md に、Angular・Node の版、コマンド、判断 D-01〜D-05 が書かれているか

最後に、人が決める必要があること（判断 D-01〜D-05 のうち未決のもの）を質問の形で並べてください。
```
