#!/usr/bin/env bash
# upstream-checks-test.sh — dev/upstream-checks.sh の touched 段をフィクスチャ repo で検査する（ネットワーク不使用）。exit 0 = 全件通過
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SRC="$HERE/upstream-checks.sh"
T=$(mktemp -d "${TMPDIR:-/tmp}/upstream-checks-test.XXXXXX")
trap 'rm -rf "$T"' EXIT
fail=0
ok() { echo "  ✅ $1"; }
ng() { echo "  ❌ $1"; fail=1; }
eq() { [ "$2" = "$3" ] && ok "$1" || ng "$1（want: $2 / got: $3）"; }
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
unset AIDLC_TOUCHED_TESTS

git init -q -b main "$T/r" && cd "$T/r"
mkdir -p tests/unit plugins/a/tests plugins/a/stages plugins/b/tests plugins/c "$T/bin"
echo '{}' > package.json
touch tests/unit/old.test.ts tests/unit/gone.test.ts tests/unit/note.md plugins/a/tests/{plugin,more}.test.ts plugins/a/tests/helper.ts
touch plugins/a/stages/s.md plugins/b/tests/plugin.test.ts plugins/c/readme.md
git add -A && git commit -qm base
list() { "$SRC" --list-touched main "$@" | tr '\n' ' '; }
fresh() { git checkout -q -B x main; }
commit() { git add -A && git commit -qm x; }

# --- 一覧 ---
fresh; echo x > tests/unit/old.test.ts; echo x > tests/unit/new.test.ts; echo x > tests/unit/note.md; git rm -q tests/unit/gone.test.ts; commit
eq "足した・変えた単体テストだけを出す" "tests/unit/new.test.ts tests/unit/old.test.ts " "$(list)"
A="plugins/a/tests/more.test.ts plugins/a/tests/plugin.test.ts "
fresh; echo x > plugins/a/stages/s.md; commit
eq "プラグインの中身を変えたら、そのプラグインのテストを全部出す" "$A" "$(list)"
fresh; git rm -q plugins/a/stages/s.md; commit
eq "プラグインのファイルを消しただけでも出す" "$A" "$(list)"
fresh; git mv plugins/a/stages/s.md plugins/b/s.md; commit
eq "プラグインの間で移したら、両方のテストを出す" "${A}plugins/b/tests/plugin.test.ts " "$(list)"
fresh; echo x > plugins/c/readme.md; echo x > plugins/README.md; commit
eq "テストの無いプラグインと plugins/ 直下のファイルでは何も出さない" "" "$(list)"
fresh; mkdir -p plugins/n/tests; echo x > plugins/n/tests/plugin.test.ts; commit
eq "新しいプラグインのテストを出す" "plugins/n/tests/plugin.test.ts " "$(list)"
"$SRC" --list-touched no-such-commit >/dev/null 2>&1; [ $? -ne 0 ] && ok "base が無ければ失敗する" || ng "base が無いのに成功した"

# --- 段 touched の実行器の呼び方（bun と実行器は偽物）---
printf '#!/bin/sh\nexit 0\n' > "$T/bin/bun"; chmod +x "$T/bin/bun"
cat > tests/run-tests.sh <<'EOF'
echo "$*" >> "$CALLS"
case "$*" in *--smoke*) exit 0 ;; *${FAIL_ON:-none}*) exit 1 ;; esac
EOF
step() { : > "$T/calls"; PATH="$T/bin:$PATH" CALLS="$T/calls" AIDLC_TOUCHED_TESTS="$1" FAIL_ON="${2:-none}" "$SRC" "$T/logs" | sed -n 's/^STEP touched //p'; }
calls() { grep -v -- --smoke "$T/calls" | sed 's/^-P [0-9]* //' | tr '\n' ';'; }
eq "一覧が空なら PASS" PASS "$(step '')"; eq "一覧が空なら実行器を呼ばない" "" "$(calls)"
both=$'tests/unit/old.test.ts\nplugins/a/tests/plugin.test.ts\nplugins/zz/tests/plugin.test.ts'
eq "単体テストとプラグインのテストを走らせる" PASS "$(step "$both")"
eq "プラグインのテストは integration の段の名前で選び、この木に無いものは除く" \
  '--unit --no-llm --filter ^(old\.test\.ts)$;--integration --no-llm --filter ^(plugin-a-plugin)$;' "$(calls)"
eq "プラグインのテストが落ちたら FAIL" FAIL "$(step "$both" --integration)"
eq "単体テストが落ちたら FAIL（プラグインのテストが通っても）" FAIL "$(step "$both" --unit)"
eq "単体テストが落ちても、プラグインのテストを走らせる" 2 "$(grep -cv -- --smoke "$T/calls")"

[ "$fail" -eq 0 ] && echo "upstream-checks-test: PASS" || echo "upstream-checks-test: FAIL"
exit "$fail"
