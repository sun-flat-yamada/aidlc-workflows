# angular — AIDLC plugin for Angular front ends

> A plugin of the `fork/custom-for-angular` branch of this fork. It adds
> Angular-specific practice to the AI-DLC workflow without editing `core/`, so
> the branch keeps taking upstream updates cleanly. With the plugin off, the
> install is bare core.

The practices come from an in-repository AI-DLC SDK for Angular front-panel
GUIs that ran a generate → gate → fix loop against a human-written acceptance
specification. What carried over, and what did not and why, is listed in
[ADOPTION.ja.md](ADOPTION.ja.md). How the Excel case parser and the binding-table check were designed is in [PROPOSALS.ja.md](PROPOSALS.ja.md).

## What it adds

| Where | What |
| --- | --- |
| Team rules (`memory/rules.md`) | Angular house rules: the project's own Angular version and the Node.js it needs, `OnPush` everywhere and standalone + `inject()` + signals + built-in control flow + `input()`/`output()` only in versions that have them (their predecessors in older ones, e.g. Angular 12), REST through the project's API client wrapper, reuse before write, `data-ui-id` on every element a test or binding names, texts copied verbatim, which input decides what when inputs disagree, append-only shared wiring files, tests never weakened |
| Construction rules (`memory/phases/construction.md`) | The build → lint → unit-with-coverage loop until green, default thresholds 80/70/80/80, what each unit test covers |
| `functional-design` (contribution) | Step 4a: a `## UI Bindings` section in `frontend-components.md` — a YAML table binding each screen element (`ui-id`) to its operation (`operationId`), request mapping, states, transitions and per-error-kind outcomes |
| `code-generation` (contribution) | Step 2a: a `## Change Impact Map` in the plan with four zones (Reuse / Append-only / New-rebuild / Delete) and the Angular step order; Step 4a: what the developer delegation adds; the `angular-test-integrity` sensor |
| `build-and-test` (contribution) | Step 8a: the team's acceptance cases become one E2E test per case titled `[<case id>]`, selected by `data-ui-id`, REST mocked per case, expected values verbatim; Step 9a: run them, fix by failure class (Boundary / Design / API / Reuse / Test / Environment), stop after three rounds, write `angular-acceptance-results.json`; both sensors |
| `reverse-engineering` (contribution) | Step 2a: Angular workspace facts (`list_projects`, `onpush_zoneless_migration`) from the MCP server when present |
| `aidlc-developer-agent` (persona contribution) | A pointer to the Angular guide and the impact map |
| Knowledge | `aidlc-developer-agent/angular-implementation-guide.md`, `aidlc-quality-agent/angular-acceptance-gate-guide.md` |
| Sensors (advisory, at the gate) | `angular-test-integrity` scans the project's `*.spec.ts` / `*.test.ts` for `.skip`, `.only`, `xit`, `fit`, `test.fixme`, `waitForTimeout`, `force: true` and for assertions that cannot fail (inside a `try` whose `catch` does not rethrow, followed by `.catch(`, behind `if (false)`, after a `return`, or a test with none); an inline `angular-test-integrity: allow` marker no longer clears a finding. `angular-acceptance-gate` reads `angular-acceptance-results.json` (every case has a passing, non-skipped test, no unknown ids, case file unchanged; with `report` it takes the statuses from the run's Playwright JSON report instead of the agent's list; with `angular-acceptance-cases.json` it also recomputes the hashes of the cases and their source files, checks each `@ui-id` against the UI Bindings tables and, with the report, that every expected UI text, CSS value and API request of a passing case left an `aidlc-verified` annotation). A team can make either blocking with `default_severity: blocking` in the manifest |
| Command `aidlc angular-env` | Reads the project's own files and says what its Angular version allows: the Angular, TypeScript and Node.js versions (the Node range from the Angular compatibility table for 12-21; for a newer major, the installed `@angular/core`'s `engines`), the project's Node pin (`.nvmrc`, `.node-version`, `.tool-versions`, `engines`, `volta`) and whether the `node` on PATH fits, the unit-test / E2E / lint runners from `angular.json`, the build, lint and unit-test-with-coverage commands for those runners, and which Angular APIs to write with (standalone, `inject()`, signals, control flow, `input()`/`output()` only from the version that has them). `--json`. Reverse Engineering records it; Code Generation and Build and Test work from it, so an Angular 12 project gets Angular 12 code on Node 12/14. The doctor warns when the `node` on PATH is outside the range |
| Command `aidlc angular-mcp` | Adds the Angular CLI MCP server to the project's MCP settings for the harness in use (`.mcp.json`, `.kiro/settings/mcp.json`, `.cursor/mcp.json`, `.codex/config.toml`; printed for other hosts): `npx --no-install ng mcp --read-only --local-only`, i.e. the project's own CLI, on this machine, offline, changing nothing. For a project whose CLI is older than 20.2 (Angular 12, say), `--bridge` adds `bun <harness>/tools/angular-mcp-bridge.ts --cli 22.3.0` instead: a pinned newer CLI, downloaded from npm on its first start, run with `NG_DISABLE_VERSION_CHECK` on a Node.js it needs (`--node <path>`, apart from the project's own Node.js), of which the stages use `list_projects` only. Re-running without `--bridge` after an upgrade switches to the project's CLI. `--dry-run`, `--remove`, `--print`. Japanese guide: `docs/angular/05-angular-mcp.ja.md`. Reverse Engineering and Code Generation use its `list_projects`, `get_best_practices` and `onpush_zoneless_migration` tools when it is there |
| Command `aidlc angular-cases` | Reads the team's acceptance cases from `.xlsx` / `.csv` / `.tsv` tables, or the test perspectives, conditions and items written test-first from the requirements as a Markdown or text document, JSON or YAML (Japanese or English headers, labels and keys, `--alias` for others) with no dependency, into one case shape (an item keeps its perspective, conditions and requirement ids), and writes `angular-acceptance-cases.json` (cases, the source files' sha256 and the cases' sha256) plus a Markdown checklist. Build and Test writes the E2E tests from it |
| Command `aidlc angular-bindings-check` | Checks UI Bindings tables on demand (a `## UI Bindings` block, the file its `bindingsFile:` line points at, or a standalone `*.ui-bindings.yaml`): the shape, the `operationId`s against the OpenAPI contract (`apiSpecs:` or the `openapi` blocks of `contract-summary.md`), the `ui-id`s against the screen's design HTML both ways (a pressable element with no `data-ui-id` and no `data-ui-ignore` is an error, so is a button with no `on` event), and requirement ids. A draft carries `x-draft-source` and `x-review` marks; every open `x-review` is an error and `--review <out.md>` writes them as a table for people to answer, safety first. `--coverage` over all tables fails on an operation no screen calls unless it is listed under `unbound:` with a reason; `--matrix <file>` writes the binding matrix, `--json` prints the result |
| Command `aidlc angular-ui-ids` | Lists the elements of a designer's static HTML with numbers and attaches `data-ui-id` (`--assign <n>=<ui-id>`) or `data-ui-ignore` (`--ignore <n>=<reason>`) by inserting the attribute into the start tag only, so text, structure, classes and whitespace stay as the designer wrote them. `--record <map>` saves each id's locator (tag, text, classes, attributes, parent, position); when the designer replaces the HTML, `--apply <map>` re-attaches the ids by best match and reports ambiguous, missing and new pressable elements instead of guessing. A dry run unless `--write` or `--out`; `--json`. The skill is `device-gui-design-ui-ids` |
| Command `aidlc angular-binding-tests` | Writes the test perspectives a UI Bindings table promises (`BT-<ui-id>-<aspect>`: pressing sends, disabled in each device state the device model forbids, interlocks, stale data, in-flight lockout, confirm and cancel, each error kind, displays, the emergency stop) to `binding-tests.md` / `.json`, matches them against the converted acceptance cases (`--cases`) and the specs whose titles carry the ids (`--specs`); with `--specs`, a perspective behind a safety rule that no case and no spec covers is an error |
| Command `aidlc angular-device-check` | For a GUI that drives a device: checks the team's device model (`device-model.yaml`: device states and where they are read, commands = `operationId`s with the states each is allowed in, confirmation and emergency priority, safety rules `SAF-*`, error table, timing) against itself, the OpenAPI contract, the UI Bindings tables (a restricted command is gated by `enabledWhen` on `device.state`, a confirmed one has a confirm dialog, the emergency stop is never gated) and the converted acceptance cases (every safety rule is verified by a case, every command's request is asserted, a request path matches the OpenAPI `servers` base path plus the path exactly, an expected request body has only properties of the request schema, a mocked status is one the operation declares); one `operationId` in two `apiSpecs` is an error, and a confirmation is answered only on `press`, with a cancel answer that never moves the device: it calls nothing, or a notice operation that tells the backend the person declined, decided per dialog in the UI Bindings (never the command itself or another device command; a notice no acceptance case expects is a warning); `--record` reads an intent's tables and cases, `--matrix` writes the safety traceability matrix, `--json`. The step-by-step guide is [docs/angular/device-gui](../../docs/angular/device-gui/README.ja.md) |
| Command `aidlc angular-openapi-check` | Checks OpenAPI documents on their own, before a device model or UI Bindings exist: an `operationId` on every operation and no duplicate, responses, an error response on every write, a `code` in error bodies, a range on every number a write sends, `servers`. A draft records its sources in `x-draft-source` and what people still have to decide in `x-review`; every open `x-review` is an error (here and in `angular-device-check`), and `--review <out.md>` writes them as a table for people to answer, safety first; `--json`. The drafting skill is `device-gui-openapi-draft` in [the guide's kit](../../docs/angular/device-gui/kit/README.ja.md) |
| Command `aidlc angular-boundary-check` | Reads the Reuse (never edited) and Append-only (lines only added) lists the person approved, from the space's `project.md` or the plan's `## Change Impact Map` (`--from`), and `git diff --numstat` from `--base` (default `HEAD`), plus untracked files: a changed Reuse file and an Append-only file that lost lines are errors, a changed `package.json` or lock file a warning. It reads only and never reverts; `--json` |
| Command `aidlc angular-as-is-scan` | Lists what a code-only graphify graph does not see (it treats `.html` as a document and skips OpenAPI): routes with their component or lazy module, dialogs opened in code (`.open(SomeComponent`), `@Component`s nothing names, and direct `HttpClient` calls (and those through `--wrapper` classes), each with `path:line`; `--check <codekb>` reports the ones the reverse-engineering records do not name; `--out`, `--json` |
| Sensor `angular-ui-bindings` (advisory, at the gate) | The same check at the Functional Design gate; at the Code Generation gate it also checks that every bound `ui-id` is on a template in the app's source roots (`angular.json` `sourceRoot`, else `src/`) |
| Doctor check | The plugin's files are installed; in an Angular workspace, an advisory row when the MCP server is not configured, or when it is still the bridge although the project's CLI now has `ng mcp` |

Advisory gate checks report their findings to the agent before the gate opens,
so the agent fixes them first; they never block the person.

## Install

The packager builds the plugin for every harness with the rest of the tree:

```bash
bun scripts/package.ts                    # emits dist/plugins/angular/<harness>/
bun dist/claude/.claude/tools/aidlc-plugin-validate.ts plugins/angular
```

Then install it like any AI-DLC plugin, e.g. in Claude Code:

```
/plugin marketplace add <this-repo-or-path>/dist/plugins
/plugin install aidlc-angular@aidlc-plugins
# start a fresh session: the SessionStart hook composes it
```

For Kiro and other hosts, see
[Authoring a Plugin §5](../../docs/harness-engineering/10-authoring-a-plugin.md).

## Test

```bash
bun scripts/package.ts
bun test plugins/angular/tests/plugin.test.ts
```

The tests run the content validator, the sensors' `main(argv)` contract and
verdicts, and compose the plugin into a Claude install to check that sensors,
scripts, knowledge, graph bindings, stage steps and team rules land.
