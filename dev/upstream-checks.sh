#!/usr/bin/env bash
# upstream-checks.sh — upstream（awslabs/aidlc-workflows）自身の検査を、fork の品質ゲート用に段ごとに走らせる
#
# 使い方:
#   dev/upstream-checks.sh [log-dir]
#     カレントディレクトリ（リポジトリのルート）で次の段を順に走らせ、段ごとに 1 行
#     「STEP <名前> PASS|FAIL」を標準出力に出す。詳細ログは <log-dir>/<名前>.log（既定 ./tmp/upstream-checks）。
#       install  bun install --frozen-lockfile
#       check    bun run check（package の決定性・3 つの tsconfig の型検査・Biome）
#       smoke    bash tests/run-tests.sh --smoke --no-llm（upstream の PR CI の Linux smoke と同じ層）
#       touched  環境変数 AIDLC_TOUCHED_TESTS（改行区切りのテストのパス）のうち、この木にあるものだけを
#                bash tests/run-tests.sh --no-llm --filter で走らせる（#46・#53）。
#                tests/unit/*.test.ts は --unit、plugins/<名前>/tests/*.test.ts は --integration（実行器での段）。
#                一覧が空か、どれもこの木に無ければ PASS（base に無い新しいテストは base では走らない）。
#     install が落ちたら以降は走らせない（FAIL として出す）。
#   dev/upstream-checks.sh --list-touched <base> [head]
#     AIDLC_TOUCHED_TESTS に入れる一覧を出す: base から head（既定 HEAD）で足した・変えた tests/unit/*.test.ts と、
#     中身が 1 つでも変わった（消えた）プラグインの、head にあるすべてのテスト。
#
# 終了コード: 0=全段 PASS 1=どれかが FAIL 2=使い方の誤り
# 段の名前と出力形式は .github/workflows/quality-gate.yml が base との比較に使う（変えるなら両方を直す）。
set -uo pipefail

list_touched() {
  local base=$1 head=${2:-HEAD} changed name
  changed=$(git -c core.quotePath=false diff --no-renames --name-only "$base" "$head" -- plugins) || return 2
  git diff --name-only --diff-filter=AM "$base" "$head" -- 'tests/unit/*.test.ts' || return 2
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    git ls-tree --name-only "$head" "plugins/$name/tests/" | grep '\.test\.ts$' || true
  done <<<"$(printf '%s\n' "$changed" | sed -n 's|^plugins/\([^/]*\)/.*|\1|p' | sort -u)"
}

if [ "${1:-}" = "--list-touched" ]; then
  [ -n "${2:-}" ] || { echo "使い方: dev/upstream-checks.sh --list-touched <base> [head]" >&2; exit 2; }
  list_touched "$2" "${3:-HEAD}"; exit
fi

LOG_DIR=${1:-tmp/upstream-checks}
[ -f package.json ] && [ -d tests ] || { echo "ERROR: aidlc-workflows のルートで実行してください" >&2; exit 2; }
mkdir -p "$LOG_DIR"
LOG_DIR=$(cd "$LOG_DIR" && pwd)
SMOKE_PARALLEL=${SMOKE_PARALLEL:-8}
SMOKE_TIMEOUT=${SMOKE_TIMEOUT:-5400}

rc=0
run_step() {
  local name=$1; shift
  if "$@" >"$LOG_DIR/$name.log" 2>&1; then echo "STEP $name PASS"
  else echo "STEP $name FAIL"; rc=1; return 1; fi
}

if run_step install bun install --frozen-lockfile; then
  run_step check bun run check || true
  run_step smoke bash tests/run-tests.sh -P "$SMOKE_PARALLEL" --no-llm --smoke --run-timeout "$SMOKE_TIMEOUT" || true
  units=() plugins=()
  quote() { sed 's/[][\.*^$()+?{}|]/\\&/g'; }  # --filter は正規表現
  while IFS= read -r t; do
    [ -f "$t" ] || continue
    case "$t" in
      tests/unit/*.test.ts) units+=("$(basename "$t" | quote)") ;;
      plugins/*/tests/*.test.ts)
        # 実行器での名前は plugin-<プラグイン>-<ファイル名>（どのプラグインも plugin.test.ts なので、ファイル名では選べない）
        p=${t#plugins/}; plugins+=("$(printf 'plugin-%s-%s\n' "${p%%/*}" "$(basename "$t" .test.ts)" | quote)") ;;
    esac
  done <<<"${AIDLC_TOUCHED_TESTS:-}"
  only() { local tier=$1; shift; bash tests/run-tests.sh -P "$SMOKE_PARALLEL" "$tier" --no-llm --filter "^($(IFS='|'; echo "$*"))\$"; }
  touched() {
    local r=0
    [ "${#units[@]}" -eq 0 ] || only --unit "${units[@]}" || r=1
    [ "${#plugins[@]}" -eq 0 ] || only --integration "${plugins[@]}" || r=1
    [ "$((${#units[@]} + ${#plugins[@]}))" -gt 0 ] || echo "この変更で走らせる単体テスト・プラグインのテストはありません"
    return "$r"
  }
  run_step touched touched || true
else
  echo "STEP check FAIL"
  echo "STEP smoke FAIL"
  echo "STEP touched FAIL"
fi
exit "$rc"
