# Implementation Plan: Multi-Persona Review Fixes (#31, #32, #33)

## Target Issues
- #31: `aidlc-session-end.ts` missing `enterHookWorkflow().restore()` and `codex`/`copilot` `emit.ts` mutating `process.env.AIDLC_HARNESS_*` without restoring.
- #32: `aidlc-sensor-traceability.ts` symlink escape bypass via fail-open `insideProject()` and unpinned `@v4` GitHub Actions in fork workflows (`auto-merge.yml`, `quality-gate.yml`, `upstream-sync.yml`).
- #33: `core/templates/onboarding-harness.md` missing `aidlc-issue-report` skill entry and stating Bun is unconditionally required despite native `aidlc` binary installs.

## Changes
1. `core/hooks/aidlc-session-end.ts`: Capture `restore` callback from `enterHookWorkflow()` and invoke it in a `finally` block covering the rest of `run()`.
2. `harness/codex/emit.ts` & `harness/copilot/emit.ts`: Save and restore `process.env.AIDLC_HARNESS_DIR` and `process.env.AIDLC_HARNESS_NAME` in a `try`/`finally` block.
3. `core/tools/aidlc-workspace-repos.ts` & `core/tools/aidlc-sensor-traceability.ts`: Add fail-closed `realPathInsideProject()` resolving real paths and call it from `codeTargetProblem()` while preserving `insideProject()` semantics for `aidlc-plan-approval-guard.ts`.
4. `.github/workflows/auto-merge.yml`, `.github/workflows/quality-gate.yml`, `.github/workflows/upstream-sync.yml`: Pin `actions/checkout` and `actions/upload-artifact` to the repository's standard full commit SHAs.
5. `core/templates/onboarding-harness.md`: Add `aidlc-issue-report` under `AI-DLC Structure` and clarify native `aidlc` vs copy-channel `bun` execution for hooks and tools.
6. Tests: Add unit test coverage for symlink escape in traceability sensor and `aidlc-session-end` env restoration.

## Verification
- `bun scripts/package.ts && bun scripts/package.ts --check`
- `bun run typecheck && bun run lint`
- `./dev/change-dev.sh plan-check origin/fork/custom`
- Targeted unit tests via `bun test`
