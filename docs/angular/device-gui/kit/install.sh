#!/usr/bin/env bash
# install.sh — 装置制御 GUI のキット（skills・prompts・インプットの雛形）を対象の Angular リポジトリへ置く。
#
#   bash install.sh <target-repo> [--host <name>[,<name>...]|all] [--skills-dir <dir>] [--dry-run] [--force]
#
#   --host          skills を置くホスト（カンマ区切りで複数可。既定 claude）
#                   claude → .claude/skills  copilot → .github/skills  kiro → .kiro/skills
#                   codex → .agents/skills   cursor → .cursor/skills   opencode → .aidlc/skills
#                   all → 上の 6 か所すべて
#   --skills-dir    skills を <target>/<dir>/ に置く（上の場所を使わないホスト向け）
#   --dry-run       何を置くかを表示するだけ
#   --force         既にあるファイルも上書きする（既定は上書きしない）
#
# 対象の src/・package.json・angular.json・aidlc/ には触れない。終了コード: 0 成功 / 1 失敗 / 2 使い方の誤り。
set -euo pipefail

KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
usage() { sed -n '2,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2; }

TARGET=""; HOST="claude"; SKILLS_DIR=""; DRY=0; FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --host|--skills-dir)
      [ $# -ge 2 ] && [ -n "$2" ] || { echo "$1 needs a value" >&2; usage; }
      if [ "$1" = "--host" ]; then HOST="$2"; else SKILLS_DIR="$2"; fi
      shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage ;;
    -*) echo "unknown option: $1" >&2; usage ;;
    *) [ -z "$TARGET" ] || { echo "one target only" >&2; usage; }; TARGET="$1"; shift ;;
  esac
done
[ -n "$TARGET" ] || usage
[ -d "$TARGET" ] || { echo "not a directory: $TARGET" >&2; exit 1; }
TARGET="$(cd "$TARGET" && pwd)"

dirs=()
if [ -n "$SKILLS_DIR" ]; then
  case "$SKILLS_DIR" in /*|*..*) echo "--skills-dir must be a path inside the target (no leading / and no ..)" >&2; exit 2 ;; esac
  case "${SKILLS_DIR#./}" in src|src/*|aidlc|aidlc/*|node_modules|node_modules/*|docs/device-gui|docs/device-gui/*) echo "--skills-dir must not be under src/, aidlc/, node_modules/ or docs/device-gui/" >&2; exit 2 ;; esac
  dirs+=("$SKILLS_DIR")
else
  [ "$HOST" = "all" ] && HOST="claude,copilot,kiro,codex,cursor,opencode"
  IFS=',' read -r -a hosts <<< "$HOST"
  for h in "${hosts[@]}"; do
    case "$h" in
      claude) d=".claude/skills" ;;
      copilot) d=".github/skills" ;;
      kiro) d=".kiro/skills" ;;
      codex) d=".agents/skills" ;;
      cursor) d=".cursor/skills" ;;
      opencode) d=".aidlc/skills" ;;
      *) echo "--host takes claude, copilot, kiro, codex, cursor, opencode or all (or use --skills-dir): $h" >&2; exit 2 ;;
    esac
    case " ${dirs[*]-} " in *" $d "*) ;; *) dirs+=("$d") ;; esac
  done
fi

[ -f "$TARGET/angular.json" ] || echo "note: $TARGET has no angular.json; is it the Angular workspace root?" >&2

placed=0; kept=0; refused=0
TARGET_REAL="$(cd "$TARGET" && pwd -P)"
inside() { # inside <target-relative path>: the nearest existing ancestor resolves inside the target (no symlink escape)
  local d="$TARGET/$(dirname "$1")"
  while [ ! -d "$d" ]; do d="$(dirname "$d")"; done
  case "$(cd "$d" && pwd -P)/" in "$TARGET_REAL"/*) return 0 ;; *) return 1 ;; esac
}
put() { # put <source file> <target-relative path>
  local src="$1" rel="$2" dst="$TARGET/$2"
  if ! inside "$rel" || [ -L "$dst" ]; then
    echo "  refuse  $rel (a symlink leads outside the target)" >&2; refused=$((refused + 1)); return
  fi
  if [ -e "$dst" ] && [ "$FORCE" -eq 0 ]; then
    echo "  keep    $rel (exists; --force to overwrite)"; kept=$((kept + 1)); return
  fi
  if [ "$DRY" -eq 1 ]; then echo "  would   $rel"; else mkdir -p "$(dirname "$dst")"; cp "$src" "$dst"; echo "  placed  $rel"; fi
  placed=$((placed + 1))
}

echo "Kit: $KIT"
echo "Target: $TARGET"
for d in "${dirs[@]}"; do
  echo "Skills -> $d/"
  for f in "$KIT"/skills/*/SKILL.md; do
    name="$(basename "$(dirname "$f")")"
    put "$f" "$d/$name/SKILL.md"
  done
done
echo "Inputs (templates) -> docs/device-gui/"
while IFS= read -r f; do
  put "$f" "docs/device-gui/${f#"$KIT"/templates/}"
done < <(find "$KIT/templates" -type f | sort)
echo "Prompts -> docs/device-gui/prompts/"
for f in "$KIT"/prompts/*.md; do put "$f" "docs/device-gui/prompts/$(basename "$f")"; done

if [ "$DRY" -eq 1 ]; then echo "Dry run: $placed file(s) would be placed, $kept kept, $refused refused."
else echo "$placed file(s) placed, $kept kept, $refused refused."; fi
[ "$refused" -eq 0 ] || exit 1
cat <<'NEXT'
Next:
  1. Copy docs/device-gui/project-memory.md into aidlc/spaces/<space>/memory/project.md and fill it in.
  2. Fill the inputs under docs/device-gui/ (see docs/device-gui/README.md). With no OpenAPI yet, put the
     source data under docs/device-gui/api/sources/ and use the skill device-gui-openapi-draft. Give the design
     HTML its data-ui-id with the skill device-gui-design-ui-ids, and draft the screen-to-API binding file
     (docs/device-gui/bindings/<screen>.ui-bindings.yaml) with the skill device-gui-bindings-draft. Then run:
       aidlc angular-openapi-check docs/device-gui/api/<device>-api.openapi.yaml
       aidlc angular-ui-ids docs/device-gui/design/<screen>.html
       aidlc angular-bindings-check docs/device-gui/bindings/*.ui-bindings.yaml --coverage
       aidlc angular-device-check docs/device-gui/device/device-model.yaml
  3. Run every check as CI will: DEVICE_GUI_SPECS= bash docs/device-gui/ci/device-gui-checks.sh
     (copy docs/device-gui/ci/device-gui-checks.yml to .github/workflows/ for GitHub Actions).
  4. Start with docs/device-gui/prompts/P0-setup.md.
NEXT
