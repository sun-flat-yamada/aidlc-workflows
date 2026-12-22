# 工程ごとの依頼文（prompts）

AI-DLC を動かしているホスト（Claude Code・Kiro・Codex・Cursor・Copilot など）のチャットに、そのまま貼って使う依頼文です。
`<...>` を埋めてから貼ります。手順と、各工程のゲートで人が確かめることは、手順書 `docs/angular/device-gui/03-workflow.ja.md`（aidlc-workflows の `fork/custom-for-angular`）にあります。

| ファイル | 工程 | AI-DLC の段 |
| --- | --- | --- |
| [P0-setup.md](P0-setup.md) | P0 準備 | — |
| [P1-as-is.md](P1-as-is.md) | P1 既存コード解析 | reverse-engineering |
| [P2-inputs-ready.md](P2-inputs-ready.md) | P2 入力の準備完了 | （Gate 0） |
| [P3-start-intent.md](P3-start-intent.md) | P3 要件 | requirements-analysis（refined-mockups） |
| [P4-contract.md](P4-contract.md) | P4 契約 | contract-design |
| [P5-functional-design.md](P5-functional-design.md) | P5 機能設計 | units-generation → functional-design |
| [P6-test-first.md](P6-test-first.md) | P6 テストファースト | build-and-test の前倒し |
| [P7-code-generation.md](P7-code-generation.md) | P7 コード生成 | code-generation |
| [P8-acceptance.md](P8-acceptance.md) | P8 受け入れ | build-and-test |
| [P9-hil-and-release.md](P9-hil-and-release.md) | P9 実機確認 | — |
| [R-change-request.md](R-change-request.md) | 仕様変更のとき | 該当の段に戻る |
| [R-escalation.md](R-escalation.md) | 3 ラウンドで止まった・AI が迷ったとき | — |

**共通の約束**（どの依頼文にも効かせたいこと。`project.md` にも書いておく）:

- 入力（`docs/device-gui/` の要件・デザイン・OpenAPI・装置モデル・受け入れケース）は人が決めたもので、AI は変えない。食い違いは質問か Assumptions に書く。安全に関わるものは必ず質問。
- Angular 12。新しい版の API（standalone・`inject()`・signals・`@if`・`input()`）は使わない。
- 非常停止を無効にしない・確認を挟まない・送った非常停止の要求を中止しない・その失敗と遅延の文言を画面を移っても見えるようにする・コマンドを自動で再送しない。
