---
name: device-gui-device-model
description: Use when drafting or updating device-model.yaml for a device-control GUI (device states and where they are read, commands as OpenAPI operationIds with allowed states, confirmation and emergency priority, SAF-* safety rules, error table, timing) from the requirements, OpenAPI, device manuals and existing code, leaving every value the sources do not state as UNKNOWN for the device owner.
---

# device-gui-device-model: 装置モデルの下書きを作る（値は人が決める）

## いつ使うか

- 工程 P2。`docs/device-gui/device/device-model.yaml` がまだ無い、または OpenAPI・要件が変わって追随が要るとき。
- **これは下書き**です。装置担当が値を確かめ、安全の責任者が `safety` を承認して初めて入力になります。

## 入力

- 要件 `docs/device-gui/requirements/*.md`
- OpenAPI `docs/device-gui/api/*.openapi.yaml` と実機の応答サンプル `docs/device-gui/api/examples/`
- 装置の知識 `aidlc/spaces/<space>/knowledge/device/`（取扱説明書・状態遷移図・エラーコード表の抜粋）
- 既存コード（P1 の codekb。既存の画面が装置状態をどう扱っているか）
- 書式: `docs/device-gui/device/device-model.yaml` の雛形（キットの `templates/device/device-model.yaml`）

## 手順

1. **装置状態**: OpenAPI の状態の列挙（`enum`）を `state.values` にする。状態を返す操作と項目を `state.source` に。周期・鮮度の値は要件か知識にあれば写し、無ければ `UNKNOWN`。
2. **コマンド**: 装置を変える操作（POST / PUT / PATCH / DELETE）を 1 つずつ `commands` に入れる（キーは `operationId`）。
   - `allowedIn`: 要件・取扱説明書・状態遷移図に書かれた「どの状態で操作できるか」を写す。**書かれていなければ推測で埋めず**、`allowedIn: [UNKNOWN]` としてコメントに質問を書く（検査はエラーになる。それでよい。人が埋めるまで先へ進めないため）。
   - `confirm`: 要件に確認とあれば `required`。
   - `onCancel`: 確認の「キャンセル」をバックエンドに伝える仕様（OpenAPI にキャンセルの通知の操作がある、要件に「キャンセルを記録する」等）なら、その `operationId`。装置を動かさない操作に限る。根拠が無ければ書かず、要否を質問する。
   - `priority: emergency`: 非常停止だけ。`allowedIn: any`、`confirm` なし。
   - 画面に出さない操作は `ui: none` とコメントで理由。
3. **遷移**: コマンドによる遷移（`by: <operationId>`）と、装置が自分で変わる遷移（`by: "event:<名前>"`）を書く。根拠の無い遷移は書かない。
4. **安全制約**: 要件・取扱説明書の安全に関わる記述を `SAF-<番号>` にする。`kind` を選び、`statement` を**確かめられる 1 文**（「〜のときは〜できない」「〜は〜秒以内に〜」）で書き、根拠（文書名と節）をコメントに残す。
   次の 4 つは装置制御 GUI でほぼ必ず要るので、根拠が無くても**候補として**挙げ、採否を質問する: 非常停止（`emergency`）、通信途絶（`stale`）、二重送信の防止（`lockout`）、確認が要る操作（`confirm`）。
5. **エラー表**: OpenAPI のエラーのステータスと `code` を種類（`validation`・`interlock`・`state-conflict`・`busy`・`default` など）にまとめ、画面の文言は要件・デザインにあるものだけ写す。無ければ `message: UNKNOWN`。
6. **時間**: `requestTimeout`・ポーリングの周期・確認の待ち時間など。根拠の無い値は `UNKNOWN`。
7. 検査を実行し、結果を添えて人に出す。`UNKNOWN` と雛形の `<...>` は `not filled in yet` のエラーになる（人が埋めるまで先へ進めないため。それでよい）。それ以外のエラーは 0 にしてから出す。
   ```bash
   aidlc angular-device-check docs/device-gui/device/device-model.yaml --matrix .aidlc-tmp/safety-matrix.md
   ```

## 出力

- `device-model.yaml` の下書き（または差分）。各値の根拠を YAML のコメントで（`# REQ-DASH §2 FR-DASH-03`・`# 取扱説明書 4.2`）。
- 質問の一覧: `UNKNOWN` の箇所、候補として挙げた安全制約の採否、資料同士の食い違い。

## 守ること

- **安全制約・許す状態・非常停止の扱いを推測で決めない。** 「普通はこう」で埋めた値は、AI の推測として人に通り、実機で事故になる。必ず根拠か質問。
- 人が確定した値を、後の工程の都合（テストが通らない等）で書き換えない。変えたいときは理由を添えて人に提案する。
