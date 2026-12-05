# Angular Acceptance Gate Guide (angular plugin)

The team's human-written acceptance cases (a spreadsheet of subsystem tests,
or the test perspectives, conditions and items written test-first right after
the requirements) are the final quality gate of an Angular build: the AI does
not decide for itself that it is done.

## Why

- "The tests pass" means little when the same agent wrote the code and the
  tests. Cases written by people before the build are an independent oracle.
- The gate only holds if it cannot be softened: expected values unchanged,
  nothing skipped, every case covered.

## Case format that automates well

| Column | Notation |
| --- | --- |
| Case ID | Unique, e.g. `ST-NET-003` |
| Steps | Numbered lines; elements as `@<ui-id>` |
| API responses (mock) | `GET /api/v1/x -> 200 {json}`, one per line, in call order |
| Expected UI | Free text with `@<ui-id>` |
| Expected CSS | `@<ui-id> { property: computed-value }` |
| Expected API request | `PUT /api/v1/x {json subset}`, or "is not sent" |
| Notes | Requirement IDs for traceability |

`@<ui-id>` must name an element in the `## UI Bindings` table; flag one that
does not before writing tests.

## Test-first cases outside a spreadsheet

The same fields can be written as a document. Labels and keys are the column
names above, in Japanese or English (`観点` / perspective, `条件` / conditions,
`要求ID` / requirements, `手順`, `期待結果`, ...):

- **Markdown or text**: a heading `## 観点: <name>` opens a perspective; a
  heading that starts with a test ID (`### ST-001 <title>`) or a line
  `テストID: ST-001` opens an item; `- 手順:` and the list below it, or
  `**期待結果**: ...`, fill a field. Conditions, requirement ids and priority
  written under a perspective before its items apply to every item in it; a
  condition line `C-01: <text>` there is a definition an item names by id
  (`- 条件: C-01`). A case table inside the document is read under the same
  perspective.
- **JSON or YAML**: a list of items, or `perspectives` (or `観点`) holding
  `conditions` and `items` (or `条件` / `項目`), nested as deep as the design
  goes; a condition object with items under it is a condition of each of them.

The converter warns when a defined condition is tested by no item and when a
perspective has no items: in test-first design those are gaps, not noise.

## Reading the cases

Convert the team's file with `aidlc angular-cases <file>... --out
<record>/construction/build-and-test` (`.xlsx`, `.csv`, `.tsv`, `.json`,
`.yaml`, or a Markdown / text document with or without tables; add `--alias
"<header>=<field>"` for a header or label it does not know). It writes
`angular-acceptance-cases.json` and a Markdown checklist; read steps and
expected values from the JSON, never retype them from the spreadsheet. The
acceptance-gate sensor recomputes the hashes in that file, so an edited case or
a changed spreadsheet shows up before the gate.

## Writing the tests

- One test per case, title `[<case id>] <case title>`; one test covers one case.
- Mock the case's API responses at the network layer and record the requests;
  assert the expected requests (method, path, body subset) and the absence of
  any the case says is not sent.
- Select by `[data-ui-id]` only. Use web-first assertions; no fixed sleeps, no
  forced clicks, no `skip` / `fixme` / `only`.
- Keep expected values in the case data where the runner allows, rather than
  copying them into the test, so they cannot drift.
- Assert every expected value unconditionally: never inside `if`, a loop, a
  `try` whose `catch` swallows the failure, or after an early `return`. Right
  after each one passes, add the annotation
  `{ type: "aidlc-verified", description: "<case id>:<ui|css|api>:<index>" }`
  (one small helper per kind does both), and run with Playwright's JSON
  reporter so the gate reads the run, not a summary.

## Gate rule

Pass only when the case file is unchanged since the start (hash before equals
hash after), every case has at least one test and all its tests passed, no test
is skipped, and no test names an unknown case. `skipped` never counts as
`passed`, and every expected value of a passing case was confirmed in the run
(its `aidlc-verified` annotation is in the Playwright JSON report). The
`angular-acceptance-gate` sensor checks this from
`angular-acceptance-results.json` and the report it names.

## Fixing failures

Classify each failure (Boundary, Design not reflected, API contract misread,
Reuse broken, Test defect, Environment) and fix the root cause in the place that
class names. Only a Test defect is fixed in the test, and then only its selector
or waiting. Bound the loop: after three rounds with the same case failing, stop
and bring the remaining failures to the person.
