# Implementation Plan: run the unit tests a PR adds or changes in the quality gate (#46)

## Target Issue
- #46: the fork quality gate runs only install / `bun run check` / smoke, so a unit test a PR adds or changes
  never runs in CI (PR #34's `t-realpath-inside-project.test.ts`), and that test's header describes a
  session-end test that does not exist.

## Changes
1. `dev/upstream-checks.sh`: new step `touched`. It reads `AIDLC_TOUCHED_TESTS` (newline-separated paths under
   `tests/unit/`), keeps the files that exist in the tree being checked, and runs them with
   `bash tests/run-tests.sh --unit --no-llm --filter '^(<names>)$'`. No files means PASS.
2. `.github/workflows/quality-gate.yml`: before the head checks, list the `tests/unit/*.test.ts` files added or
   modified between the base and the head (`git diff --diff-filter=AM`) and export `AIDLC_TOUCHED_TESTS`. The
   existing base comparison then turns red only when a touched test passes on base and fails on head (a new
   test that is missing on base is skipped there, so its failure on head is new).
3. `tests/unit/t-realpath-inside-project.test.ts`: the header says only what the file checks.

## Verification
- `dev/upstream-checks.sh` step `touched` with and without `AIDLC_TOUCHED_TESTS` (local run of the touched step).
- `./dev/change-dev-test.sh`, `./dev/fork-sync-test.sh`
- `./dev/change-dev.sh plan-check origin/fork/custom`
