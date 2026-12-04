# Angular 12 の装置制御 GUI を AI と開発する手順書

[← Angular 版ガイドへ戻る](../../../README.ja.md)

Angular 12 の既存コードベースに、**デザイン HTML で渡されたダッシュボード画面**と、それに対応する **REST API の操作**を実装する
**装置制御用 GUI** を、AI エージェントと確実に開発するための手順書です。人が何を用意し、どこに置き、どの順番で AI と作業し、
どこで何を確かめるかを、最初の準備から実機確認まで通しで説明します。そのまま使える skills・プロンプト・インプットの雛形・実例も同梱しています。

---

## この手順書が前提にする道具

| 道具 | この手順書での役目 | 正本 |
| --- | --- | --- |
| [AI-DLC](https://github.com/awslabs/aidlc-workflows)（この fork の `fork/custom-for-angular`） | 工程の進行役。要件 → 契約 → 機能設計 → コード生成 → ビルドとテストを、承認ゲート付きで進める | [01. 導入手順](../01-setup.ja.md) |
| `angular` プラグイン | Angular の書き方の規約、`## UI Bindings`（画面要素 ⇄ API ⇄ 状態。画面と API の対応表の書式）、受け入れケースの最終ゲート、**装置モデルの検査（`angular-device-check`）**、`data-ui-id` の付与と付け直し（`angular-ui-ids`）、対応表からのテストの観点（`angular-binding-tests`） | [plugins/angular](../../../plugins/angular/README.md) |
| `codebase-atlas` プラグイン | 既存コード解析（reverse-engineering）の全主張に `path:line` の根拠を付け、graphify の数え直しで網羅を確かめる | [plugins/codebase-atlas](../../../plugins/codebase-atlas/README.md) |
| [graphify](https://github.com/Graphify-Labs/graphify)（検証済みの fork のコミット `sun-flat-yamada/graphify@14f35e3` に固定。[01 §4](01-environment.ja.md#graphify)） | 既存コードを AST で数え直す独立した物差し。`explain`・`path`・`query` で調べる索引にもなる | [01. 導入手順 §6](../01-setup.ja.md#install-graphify) |
| [Angular CLI MCP サーバー](https://angular.dev/ai/mcp) | ワークスペースの事実（プロジェクト・ビルダー・テストの種類・Angular の版）を推測せずに取る。Angular 12 ではブリッジ方式で `list_projects` だけを使う | [04. Angular 12 での書き方 §6](04-angular12.ja.md#angular-cli-mcp-on-angular-12) |
| [Codebase Atlas](https://github.com/sun-flat-yamada/codebase-atlas)（[sample-reverse-spec-flow](https://github.com/aws-samples/sample-reverse-spec-flow) の発展版） | 既存アプリの**現行仕様書**一式が成果物として要るときだけ使う、深いリバースエンジニアリング（`--playbook angular-typescript`） | [03. 工程 P1](03-workflow.ja.md#p1-as-is) |

AI-DLC とプラグインの導入（[01. 導入手順](../01-setup.ja.md)）と、一般的な入力物の書き方（[02. 入力物](../02-inputs.ja.md)）・
ゲート（[03. 開発フロー](../03-workflow.ja.md)）・コマンド（[04. コマンド](../04-commands-and-checks.ja.md)）は既存の文書が正本です。
この手順書は、そこに**装置制御に固有の部分**（装置の状態・コマンド・安全制約）と **Angular 12 に固有の部分**を足し、1 本の流れにつなぎます。

---

## 全体の流れ

```mermaid
flowchart TB
  subgraph H["人が用意する（docs/device-gui/）"]
    I1[I-01 要件<br/>FR / AC / NFR]
    I2[I-02 デザイン HTML<br/>data-ui-id]
    I3[I-03 OpenAPI<br/>operationId・エラー]
    I4[I-04 装置モデル<br/>状態・コマンド・SAF・エラー表]
    I5[I-05 画面・操作環境の制約]
    I6[I-06 受け入れケース<br/>観点・条件・項目]
    I8[I-08 プロジェクト規約<br/>project.md]
    I10[I-10 画面と API の対応表<br/>ui-id × operationId]
  end
  P0[P0 準備<br/>環境・キット導入]
  P1[P1 既存コード解析<br/>reverse-engineering + atlas + graphify]
  P2{{P2 Gate 0<br/>入力の準備完了 DoR}}
  P3[P3 要件<br/>requirements-analysis]
  P4[P4 契約<br/>contract-design]
  P5[P5 機能設計<br/>対応表を指す + 装置モデル検査]
  P6[P6 テストファースト<br/>ケース変換・対応表から観点・E2E の骨組み]
  P7[P7 コード生成<br/>計画ゲート → 実装 → build/lint/unit]
  P8[P8 受け入れ<br/>build-and-test 最終ゲート]
  P9[P9 シミュレータ・実機確認<br/>レビュー・リリース]
  P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8 --> P9
  H --> P2
  P8 -- 失敗: 分類して最小修正<br/>3 回で止めて人へ --> P7
  P9 -- 仕様の変更 --> P2
```

| 工程 | AI-DLC の段 | 人がすること | AI がすること | 出口（ゲート） |
| --- | --- | --- | --- | --- |
| P0 準備 | （導入） | 環境を用意し、キットを入れ、判断 D-01〜D-05 を決める | 環境の点検、`angular-env` の報告 | `aidlc doctor`・`angular-env` が想定どおり |
| P1 既存コード解析 | `reverse-engineering` | 解析結果を読み、`UNKNOWN` に答える | codekb を根拠付きで書く。流用カタログと境界の候補を出す | `atlas-citations`・`atlas-coverage` の指摘 0、人の承認 |
| P2 入力の準備完了 | （Gate 0。工程外） | I-01〜I-10 を揃える。AI の指摘と `x-review` に答える。画面と API の対応表を確定する | 入力の点検（skill `device-gui-inputs-ready`）、`data-ui-id` の付与と付け直し（`aidlc angular-ui-ids`）、OpenAPI と対応表のたたき台 | DoR チェックリストがすべて済み、CI の雛形がエラー 0 |
| P3 要件 | `requirements-analysis` | 要件・安全制約が漏れなく入ったか確かめる | `requirements.md` に整理 | 人の承認 |
| P4 契約 | `contract-design` | OpenAPI と装置の実際が合うか確かめる | `contract-summary.md`（OpenAPI ファイルを参照） | 人の承認 |
| P5 機能設計 | `functional-design` | 状態・遷移・エラー時の動作・安全制約の写し方を確かめる | `## UI Bindings` を対応表（I-10）に向け、部品を設計し、`angular-bindings-check`・`angular-device-check` を通す | 両検査のエラー 0、追跡表を人が承認 |
| P6 テストファースト | `build-and-test` の前倒し | 受け入れケースを確定する（AI は変えない） | `angular-cases` で変換、対応表からテストの観点を作り（`angular-binding-tests`）、E2E の骨組みを先に書く | ケースの警告が人の判断で片付いている |
| P7 コード生成 | `code-generation` | 変更影響マップ（Reuse / Append-only / New / Delete）を承認、差分を確かめる | Angular 12 の書き方で実装、build → lint → unit を緑まで。単体テストは観点ごと | 計画ゲート、実装ゲート（センサー指摘 0、安全の観点がすべてテストにある） |
| P8 受け入れ | `build-and-test` | 3 回で止まった失敗の判断 | ケースごとの E2E を実行し、分類して最小修正 | `angular-acceptance-gate` 合格、全ケース passed |
| P9 実機確認 | （工程外） | シミュレータと実機での確認、安全制約の目視確認、リリース判断 | 確認手順書と記録の雛形を作る | 実機確認記録に署名 |

各工程の詳しい手順・プロンプト・確認項目は [03. 工程別の手順](03-workflow.ja.md) にあります。

---

## 文書の構成

| 文書 | 内容 | 主な読み手 |
| --- | --- | --- |
| [01. 環境と準備](01-environment.ja.md) | 2 つの Node.js（アプリ用・道具用）、AI-DLC とプラグイン、graphify、MCP ブリッジ、キットの導入、人が最初に決めること | 開発リーダー |
| [02. インプットの定義と配置](02-inputs.ja.md) | 人が用意する I-01〜I-10 の中身・形式・置き場所・書き方の規則、準備完了の定義（DoR） | 要件担当・装置担当・デザイナー・テスト担当 |
| [03. 工程別の手順](03-workflow.ja.md) | P0〜P9 の手順、AI への依頼文、成果物、ゲート、人のレビュー | 全員 |
| [04. Angular 12 での書き方](04-angular12.ja.md) | 版による API の違い、ポーリングとコマンドの RxJS、単体テスト、E2E を別の Node で動かす方法、MCP の使い方と限界 | 開発者・レビュアー |
| [05. 装置制御のパターン集](05-device-patterns.ja.md) | 状態同期・コマンドの一生・インターロック・確認・非常停止・通信途絶・二重送信の防止を、装置モデル・UI Bindings・テスト観点・実装に写す型 | 装置担当・開発者・テスト担当 |
| [06. skills と prompts](06-skills-and-prompts.ja.md) | キットの skills とプロンプトの一覧、ホスト別の入れ方、使う場面 | 開発リーダー |
| [07. レビューのチェックリストと困ったとき](07-checklists.ja.md) | ゲートごとの確認項目、よくある失敗と対処 | レビュアー |
| [kit/](kit/README.ja.md) | 対象リポジトリへ入れる skills・プロンプト・雛形と `install.sh` | — |
| [example/](example/README.ja.md) | 装置ダッシュボードの全インプットと、機能設計の成果物の見本（検査がすべて 0 件で通る）。ID の無い差し替え HTML と、対応表・OpenAPI のたたき台 | — |

---

## 原則（この手順書の判断の軸）

1. **人が決めることと、AI が決めることを分ける。** 何を作るか（要件）、装置がどう振る舞うか（装置モデル・安全制約）、何をもって合格とするか（受け入れケース）は人が決める。
   AI は書き方（Angular 12 のコード、テストのコード）と、入力同士の食い違いの指摘を受け持つ。食い違いを AI が自分で埋めることは禁止し、必ず `Assumptions` か質問に出させる。
2. **情報ごとに持ち主を 1 つに決め、安定した ID でつなぐ。** 見た目はデザイン HTML（`data-ui-id`）、通信は OpenAPI（`operationId`）、
   画面の振る舞い（どの要素が何を呼び、何を出し、いつ押せるか）は画面と API の対応表（`ui-id` × `operationId`）、装置の振る舞いと安全は装置モデル（`SAF-*`）、
   合格の基準は受け入れケース（テスト ID）。散文でつながない。
3. **散文の規則は素通りする。だから機械で確かめる。** 入力・設計・コード・テストの各段で、検査コマンドとセンサーがつながりを確かめる。
   人のレビューは、機械で確かめられない「意味が正しいか」に集中させる。
4. **安全側に倒す。** 装置状態で禁止されるコマンドは画面で押せない（`enabledWhen`）うえに装置も拒否する、の二重にする。
   非常停止だけは逆で、どの状態でも押せて確認も挟まない。迷ったら操作を止める側に倒し、AI には推測で操作を許可させない。
5. **既存コードを壊さない。** Angular・TypeScript・テストランナーの版を機能追加の中で上げない。流用すべき共通部品は書き換えない（Reuse）。共有の配線ファイルは追記だけ（Append-only）。
6. **AI に合否を決めさせない。** 最終ゲートは人が書いた受け入れケースで、AI はケースを書き換えられない（変換時の SHA-256 で検知）。テストの `.skip` や期待値の書き換えは不合格。

---

**次のステップ**: [01. 環境と準備](01-environment.ja.md)
