---
name: device-gui-review
description: Use after code generation or before a gate on a device-control GUI change, to run an adversarial review in a separate context (a subagent that did not write the code) that tries to prove the diff violates the UI Bindings, the device model's safety rules, the Angular 12 API limits, the Reuse / Append-only boundaries or the acceptance cases, and reports only findings with file:line evidence.
---

# device-gui-review: 装置制御の変更を反証の立場でレビューする

## いつ使うか

- 工程 P7 の実装ゲートの前（7-5）と、P8 の最終ゲートの前。
- **書いた本人と別のコンテキストで行う。** ホストにサブエージェントがあれば、そのサブエージェントにこの skill を渡して依頼する（Claude Code なら Agent ツール）。無ければ新しいセッションで行う。書いた側の説明を読ませない（差分と正本だけを読ませる）。

## 正本（これと差分を突き合わせる）

- `frontend-components.md` の `## UI Bindings`・Messages・Assumptions
- `docs/device-gui/device/device-model.yaml`（`allowedIn`・`confirm`・`priority`・`safety`・`errors`・`timing`）
- `code-generation-plan.md` の Change Impact Map
- `docs/device-gui/tests/` の受け入れケースと `angular-acceptance-cases.json`
- `aidlc/spaces/<space>/memory/project.md`

## 確かめること（反証の観点）

| # | 観点 | どう確かめるか |
| --- | --- | --- |
| 1 | 安全: 許されない装置状態でコマンドが送れる経路が無いか | 各コマンドの呼び出し元を全部たどり、`enabledWhen` に当たるガード（`vm$` の真偽値・`disabled`）が `allowedIn` と一致するか。キーボード・二重クリック・ダイアログ表示中の状態変化も考える |
| 2 | 安全: 非常停止が止められる経路が無いか | 非常停止のボタンに `disabled`・`*ngIf` の条件・確認・送信中の待ちが無いか。`exhaustMap` の流れに入っていないか。要求に `timeout`・`takeUntil`・`switchMap` が付いて、時間切れや画面の破棄で中止されないか。失敗・遅延の文言がアプリ共通の場所に出て、画面を移っても残るか（画面の `message` だけ・自動で消えるトーストは指摘する） |
| 3 | 安全: 確認が飛ばされる経路が無いか | 確認必須のコマンドが、ダイアログの「実行」以外から呼ばれていないか。「キャンセル」でコマンドを送らないか（キャンセルを伝えるダイアログでは、装置を動かさない通知だけを送るか。その決定に根拠（デザインの操作仕様と OpenAPI）があるか） |
| 4 | 安全: 通信途絶・送信中に操作できないか | `stale$`・`sending` が全対象コマンドのガードに入っているか |
| 5 | 自動の再送が無いか | `retry`・`retryWhen`・失敗時の再呼び出しが、コマンドに付いていないか |
| 6 | エラーの扱い | エラー表の全種類が扱われ、文言が一字一句同じか。409 を `code` で分けているか |
| 7 | Angular 12 の範囲 | `standalone`・`inject(`・`signal(`・`@if`・`@for`・`input(`・`provideHttpClient`・TypeScript 4.4 以降の文法が無いか |
| 8 | 境界 | Reuse のファイルの変更、Append-only の行の削除・並べ替え、版の変更（`package.json`）が無いか（`git diff`） |
| 9 | 流用 | HTTP・ポーリング・確認ダイアログを新しく作っていないか（流用カタログにあるのに） |
| 10 | 後始末 | ポーリング・購読が画面を離れたら止まるか（`takeUntil`・`ngOnDestroy`） |
| 11 | テストの骨抜き | `.skip`・`fit`・`xit`・固定待ち・`force: true`・期待値の緩め・閾値の引き下げ |
| 12 | `data-ui-id` | UI Bindings の全 ID がテンプレートにあり、余分が無いか |

## 出力

指摘だけを、重い順に。**根拠（`file:line` と、正本のどこと食い違うか）の無い指摘は書かない。** 推測は「要確認」と分ける。

```markdown
| # | 重さ | 観点 | 場所 | 何が起きるか（具体的な操作と結果） | 正本 |
| --- | --- | --- | --- | --- | --- |
| 1 | 重大 | 2 非常停止 | src/app/features/dashboard/dashboard-page.component.html:48 | 送信中は非常停止が disabled になり、一時停止の応答待ちの 2 秒間押せない | device-model.yaml SAF-003 |
```

重さ: **重大**（安全制約・非常停止・誤った装置操作）／**高**（受け入れケースが落ちる・境界違反）／**中**（流用・後始末）／**低**（書き方）。

## 守ること

- コードを直さない（指摘だけ）。直すのは実装の側。
- 「たぶん大丈夫」で済ませない。経路を全部たどれなかったら、たどれなかった範囲を書く。
