# 実装計画: 非常停止の結果の知らせを、画面を離れても見えるようにする（#52）

## 目的

#42 で「画面を離れても非常停止の要求を取り消さない」と直したが、応答が遅い・失敗したときの文言は画面のコンポーネントの
`message$` に出すだけで、送った直後に別の画面へ移ると誰にも見えない。`05-device-patterns.ja.md` の試験の観点
（送った直後の画面遷移でも文言を出す）を、手引きの例のとおりに作った GUI が満たさない。

## 方針

1. `04-angular12.ja.md`: 送信と知らせをアプリ共通のサービス（`providedIn: 'root'` の `EmergencyStopService`）に移し、アプリの外枠
   （`AppComponent`）に、消えるまで残る知らせを出す。画面は今までどおり UI Bindings の `message` にも出す。
   再読み込み・タブを閉じる操作では要求も知らせも失われることを書く。
2. `05-device-patterns.ja.md`（DP-05・観点のひな形）・`07-checklists.ja.md`（P7 と実機の確認・コードの読み方）・`03-workflow.ja.md`（実機）をそろえる。
3. キット: skill `device-gui-angular12-impl`・`device-gui-review`・`device-gui-test-first`、`prompts/README.md`・`P7-code-generation.md`、
   `templates/project-memory.md`・`templates/bindings/ui-bindings.template.yaml` をそろえる。

## 確かめ方

- 例のコードを RxJS で動かし、画面を壊した後の失敗・遅延でも知らせが残ることを確かめる
- `bun test plugins/angular/tests/`、`bash tests/run-tests.sh --unit --no-llm --filter t-docs-links-reach-a-page`
