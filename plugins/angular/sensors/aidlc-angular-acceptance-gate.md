---
id: angular-acceptance-gate
kind: deterministic
fire_on: gate
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-angular-acceptance-gate.ts
default_severity: advisory
description: Checks angular-acceptance-results.json - every human-written acceptance case has a passing end-to-end test, none skipped, none unknown, case file unchanged (angular plugin, advisory)
category: document-shape
matches: "**/{aidlc-docs,intents}/**"
input_schema:
  output_path: string
  stage_slug: string
output_schema:
  pass: boolean
  findings_count: integer
  cases: integer
  passed: integer
  findings: array
timeout_seconds: 10
---

# angular-acceptance-gate sensor (angular plugin)

ADVISORY. Fires at the Build and Test gate on `build-and-test-summary.md` and
reads `angular-acceptance-results.json` in the same folder (the Build and Test
contribution of this plugin writes it). Every other deliverable passes through.

It reports a finding when:

- the results file is missing or is not valid JSON;
- a case in `cases` has no test whose title starts with `[<case id>]`;
- a test for a case did not pass, or was skipped;
- a test names a case id that is not in `cases`;
- `cases_sha256_before` and `cases_sha256_after` differ (the expected values
  were edited during the run);
- the pass rate is below `min_pass_rate` (default 1.0).

When `angular-acceptance-cases.json` (written by `aidlc angular-cases`) is in
the same folder, the case list comes from it instead of the results file, and
the sensor itself recomputes the hash of the cases and the SHA-256 of each
source file, so an edited case or a changed workbook is reported without
trusting what the agent wrote. Each case's `@ui-id` must then name an element
of a Unit's `## UI Bindings` table (when any Unit has one).

**The run itself, not the agent's account of it.** The results file is written
by the agent. When it names the run's Playwright JSON report
(`"report": "<path>"`, relative to the results file or the project; written by
`npx playwright test --reporter=json`), the sensor reads each test's status
from that report (the last attempt; a flaky or expected-to-fail test is not a
pass) and ignores the `tests` list. With the converted case file beside it, it
also checks that every expected value of each passing case was confirmed during
the run: the E2E helpers add a Playwright annotation of type `aidlc-verified`
with the description `<case id>:ui:<i>`, `<case id>:css:<i>` or
`<case id>:api:<i>` right after the assertion for `expectedUi[i]`,
`expectedCss[i]` or `expectedApi[i]` passes. A test that asserts nothing, or
catches a failed assertion, leaves the annotation out and is reported. Without
`report`, the sensor says the statuses are self-reported (a runner other than
Playwright keeps that finding; the person weighs it at the gate).

**Blocking.** The sensor is advisory by default. A team that wants the gate to
stop on it (for a GUI that drives a device) sets `default_severity: blocking`
in this manifest of its plugin copy and repackages; the person can still
override at the gate, and the override is recorded.

When the team supplied no acceptance cases, the file says
`"source": "none"` with an empty `cases` list and the sensor passes.
