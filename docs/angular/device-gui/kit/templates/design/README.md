# デザイン HTML/CSS の置き場所

`<screen>.html` と `<screen>.css` を 1 画面 1 組で置きます。規則（手順書 02 §4 の要約）:

- 実装が再現し、テストが指す要素すべてに `data-ui-id="<kebab-case>"`。全画面で一意。`<対象>-<種類>`（`start-button`）。
- 一覧は代表の 1 行だけに ID。ダイアログ・バナー・エラー文言は表示した状態で置いて ID を付ける。
- 状態で変わる見た目は CSS のクラス（`badge--running`）で表す。テストで確かめる値には `/* (test) */`。
- 文言は本番のものをそのまま。構造・文言を変えるのはデザイナー。
- ID は skill `device-gui-design-ui-ids` で AI に付けさせます。`aidlc angular-ui-ids` が開始タグに属性を足すだけで、ほかは変えません。
  付けたら `aidlc angular-ui-ids docs/device-gui/design/<screen>.html --record docs/device-gui/design/<screen>.ui-ids.yaml` で、各 ID の手がかり（タグ・文言・クラス・親）を記録します。
- **デザイナーが HTML を差し替えたら**（新しい版には ID が無いのがふつう）、記録から付け直します。曖昧なもの・見つからないもの・新しい要素は、AI が名前を案にして人が承認します。
  ```bash
  aidlc angular-ui-ids docs/device-gui/design/<screen>.html --apply docs/device-gui/design/<screen>.ui-ids.yaml   # まず何が付くかを見る（書き込まない）
  # 人が承認した --assign <番号>=<ui-id> / --ignore <番号>=<理由> を足して書き込む（未解決が残っていると --record はエラーで、記録は変わらない）
  aidlc angular-ui-ids docs/device-gui/design/<screen>.html --apply docs/device-gui/design/<screen>.ui-ids.yaml [--assign <n>=<ui-id>]... --write --record docs/device-gui/design/<screen>.ui-ids.yaml
  ```
- 押せる要素（ボタン・入力・リンクなど）に ID が無いと、`aidlc angular-ui-ids` と `angular-bindings-check` がエラーにします。
  画面の一部でない要素（別画面へのリンクなど）は `data-ui-ignore="<理由>"`（`--ignore <番号>=<理由>`）。
