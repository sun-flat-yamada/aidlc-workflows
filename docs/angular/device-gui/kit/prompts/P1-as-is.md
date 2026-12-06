# P1 既存コード解析（reverse-engineering）

```text
/aidlc 既存の Angular 12 アプリ <アプリ名> に、装置制御のダッシュボード画面 <画面名> を追加する作業を始めます。
まず既存コードを解析してください（reverse-engineering）。

- codebase-atlas の手順に従い、aidlc atlas-graph build で全ソースを数え、すべての主張に path:line の根拠を付け、
  事実・推測・UNKNOWN を分けてください。公開前に aidlc atlas-graph check を通してください。
- skill device-gui-as-is に従って、装置制御に関わる既存部品の「流用カタログ」（API クライアントのラッパー、エラーの型、
  インターセプター、ポーリング、確認ダイアログ、トースト、装置状態のストア、ルート定義、メニュー）と、
  変えてはいけない部品（Reuse）・追記だけ許す配線（Append-only）の候補を codekb に足してください。
- aidlc angular-env の結果と、MCP があれば list_projects の結果を記録してください（他の MCP ツールは使わない）。
- graphify の死角（ルート・コードで開くダイアログ・参照されない部品・HttpClient の直接呼び出し）を補うため、aidlc angular-as-is-scan --check <codekb> をエラー 0 で通してください。
- 読む場所を絞るのに graphify explain / path / query を使ってかまいませんが、根拠は原典の path:line を開いて確かめてください。
- まだ設計もコードも書かないでください。
<深い解析をした場合: 現行仕様書は <パス>/specs/ にあります。codekb の根拠として参照してください。>
```
