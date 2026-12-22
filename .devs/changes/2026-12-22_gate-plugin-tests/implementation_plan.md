# Implementation Plan: run a plugin's tests when a PR changes the plugin (#53)

## Target Issue
- #53: the `touched` step (#46) looks only at `tests/unit/*.test.ts`. This fork mostly changes `plugins/<name>/`, whose
  tests (`plugins/<name>/tests/*.test.ts`) belong to the integration tier, so neither smoke nor `touched` runs them and
  a PR that breaks a plugin is merged automatically.

## Changes
1. `dev/upstream-checks.sh --list-touched <base> [head]`: prints the tests to run, one path per line:
   `tests/unit/*.test.ts` files added or modified, and every `plugins/<name>/tests/*.test.ts` of a plugin with any
   change (deletions included). The list used to be built in the workflow file, where it could not be tested.
2. `dev/upstream-checks.sh`, step `touched`: also runs the plugin tests in the list, with
   `--integration --filter '^(plugin-<name>-<stem>)$'` (the runner's own name for them). The step name and output
   format stay the same, so the comparison with base does not change.
3. `.github/workflows/quality-gate.yml`: calls the new listing.
4. `dev/upstream-checks-test.sh` (new; run by the quality gate with the other two): the listing on a fixture
   repository, and which runner calls the step makes, with a fake `bun` and runner.
5. `dev/change-dev.md`: the description of the gate.

## Verification
- `./dev/upstream-checks-test.sh`, `./dev/change-dev-test.sh`, `./dev/fork-sync-test.sh`
- the real runner on `plugins/codebase-atlas` and `plugins/test-pro`
- `./dev/change-dev.sh plan-check origin/fork/custom`

The PR changes `.github/` and `dev/*.sh`, so it is not merged automatically (dev/change-dev.md §4).
