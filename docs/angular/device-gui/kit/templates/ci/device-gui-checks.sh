#!/usr/bin/env bash
# 装置制御 GUI の入力・対応表・テスト観点の検査を順に走らせる（キットの雛形。対象リポジトリの docs/device-gui/ci/ に置かれる）。
#
#   bash docs/device-gui/ci/device-gui-checks.sh
#
# 1 つでもエラーがあれば終了コード 1。まだ無い入力の段は飛ばして、その旨を出す。
# 変えられるもの（環境変数）:
#   AIDLC             検査コマンドの呼び方（既定: aidlc）
#   AIDLC_TOOLS_DIR   CI 等でプラグインの tools/ を直接 bun 実行するときのディレクトリ（設定すると AIDLC より優先）
#   DEVICE_GUI_DIR    入力の置き場所（既定: docs/device-gui）
#   DEVICE_GUI_OUT    表（binding-matrix・safety-matrix・binding-tests）の書き出し先（既定: device-gui-reports）
#   DEVICE_GUI_SPECS  単体テスト・E2E のスペックの場所（空白区切り。既定: src e2e acceptance。無い場所は飛ばす）。
#                     テストの観点を入れたスペック（P6）がまだ無い間は空にする（DEVICE_GUI_SPECS= ）
# bash 3.2（macOS の既定）でも動くように書いている。
set -uo pipefail
shopt -s nullglob

AIDLC=${AIDLC:-aidlc}
TOOLS_DIR=${AIDLC_TOOLS_DIR:-}
D=${DEVICE_GUI_DIR:-docs/device-gui}
OUT=${DEVICE_GUI_OUT:-device-gui-reports}
SPECS=${DEVICE_GUI_SPECS-src e2e acceptance}
fail=0
unchecked=()
mkdir -p "$OUT"

step() { printf '\n== %s\n' "$*"; }
run() {
  local rc=0
  if [ -n "$TOOLS_DIR" ]; then
    local cmd="$1"
    shift
    bun "$TOOLS_DIR/$cmd.ts" "$@" || rc=$?
  else
    # shellcheck disable=SC2086
    $AIDLC "$@" || rc=$?
  fi
  [ "$rc" -eq 0 ] || fail=1
  return "$rc"
}

step "1. OpenAPI（たたき台の x-review が残っていればエラー）"
apis=("$D"/api/*.openapi.yaml "$D"/api/*.openapi.json)
if [ ${#apis[@]} -eq 0 ]; then
  echo "飛ばす: $D/api/ に OpenAPI が無い"
  unchecked+=("OpenAPI の検査: $D/api/ に OpenAPI が無い")
else
  run angular-openapi-check "${apis[@]}"
fi

step "2. デザイン HTML の data-ui-id（押せる要素に ID が無い・重複）"
htmls=("$D"/design/*.html)
if [ ${#htmls[@]} -eq 0 ]; then
  echo "飛ばす: $D/design/ に HTML が無い"
  unchecked+=("デザイン HTML の data-ui-id 検査: $D/design/ に HTML が無い")
else
  for h in "${htmls[@]}"; do run angular-ui-ids "$h"; done
fi

step "3. 画面と API の対応表（双方向の網羅。x-review が残っていればエラー）"
tables=("$D"/bindings/*.ui-bindings.yaml "$D"/bindings/*.ui-bindings.json)
if [ ${#tables[@]} -eq 0 ]; then
  echo "飛ばす: $D/bindings/ に対応表が無い"
  unchecked+=("画面と API の対応表検査: $D/bindings/ に対応表が無い")
else
  run angular-bindings-check "${tables[@]}" --coverage --matrix "$OUT/binding-matrix.md"
fi

step "4. 受け入れケース"
cases=()
for c in "$D"/tests/*.md "$D"/tests/*.markdown "$D"/tests/*.txt "$D"/tests/*.yaml "$D"/tests/*.yml "$D"/tests/*.json "$D"/tests/*.xlsx "$D"/tests/*.csv "$D"/tests/*.tsv; do
  case "$(basename "$c")" in README.md) ;; *) cases+=("$c") ;; esac
done
CASES_JSON=""
rm -f "$OUT/angular-acceptance-cases.json"
if [ ${#cases[@]} -eq 0 ]; then
  echo "飛ばす: $D/tests/ に受け入れケースが無い"
  unchecked+=("受け入れケースの変換・検査: $D/tests/ に受け入れケースが無い")
elif run angular-cases "${cases[@]}" --out "$OUT" && [ -f "$OUT/angular-acceptance-cases.json" ]; then
  CASES_JSON="$OUT/angular-acceptance-cases.json"
fi

step "5. 装置モデル（状態・コマンド・安全制約を、OpenAPI・対応表・ケースへ）"
MODEL="$D/device/device-model.yaml"
if [ ! -f "$MODEL" ]; then
  echo "飛ばす: $MODEL が無い"
  unchecked+=("装置モデルの検査: $MODEL が無い")
else
  args=("$MODEL")
  for t in ${tables[@]+"${tables[@]}"}; do args+=(--bindings "$t"); done
  [ ${#tables[@]} -eq 0 ] && unchecked+=("装置モデルと画面の対応（非常停止の要素、許可されない状態で押せるコマンド、どの画面も呼ばないコマンド）: 対応表が無い")
  [ -z "$CASES_JSON" ] && unchecked+=("安全制約を確かめる受け入れケース: ケースが無い")
  [ -n "$CASES_JSON" ] && args+=(--cases "$CASES_JSON")
  run angular-device-check "${args[@]}" --matrix "$OUT/safety-matrix.md"
fi

step "6. 対応表から作るテストの観点（スペックを渡したとき: 安全に関わる観点がケースにもスペックにも無ければエラー）"
if [ ${#tables[@]} -eq 0 ]; then
  echo "飛ばす: 対応表が無い"
  unchecked+=("対応表から作るテスト観点の検査: 対応表が無い")
else
  args=("${tables[@]}")
  [ -f "$MODEL" ] && args+=(--model "$MODEL")
  [ -n "$CASES_JSON" ] && args+=(--cases "$CASES_JSON")
  nspecs=0
  for s in $SPECS; do if [ -e "$s" ]; then args+=(--specs "$s"); nspecs=$((nspecs + 1)); fi; done
  [ "$nspecs" -eq 0 ] && unchecked+=("安全に関わるテストの観点がケースかスペックで確かめられているか: スペックの場所（DEVICE_GUI_SPECS）が無い")
  run angular-binding-tests "${args[@]}" --out "$OUT"
fi

printf '\n表: %s/\n' "$OUT"
if [ ${#unchecked[@]} -gt 0 ]; then
  echo "未確認（入力がまだ無いので確かめていない。通ったことにはならない）:"
  for u in "${unchecked[@]}"; do echo "  - $u"; done
fi
if [ "$fail" -ne 0 ]; then echo "結果: エラーあり（上の ERROR の行を見る）"; elif [ ${#unchecked[@]} -gt 0 ]; then echo "結果: エラーなし（上の未確認を除く）"
else echo "結果: すべて通った"; fi
exit "$fail"
