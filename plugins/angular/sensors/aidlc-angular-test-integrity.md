---
id: angular-test-integrity
kind: deterministic
fire_on: gate
command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-angular-test-integrity.ts
default_severity: advisory
description: Finds weakened tests in the project's *.spec.ts files (skip, only, fixme, fixed waits, forced clicks, assertions that cannot fail) at the Code Generation and Build and Test gates (angular plugin, advisory)
category: code-quality
matches: "**/{aidlc-docs,intents}/**"
input_schema:
  output_path: string
  stage_slug: string
output_schema:
  pass: boolean
  findings_count: integer
  scanned_files: integer
  findings: array
timeout_seconds: 30
---

# angular-test-integrity sensor (angular plugin)

ADVISORY. Fires at the gate of the stages that bind it. It acts once per gate,
on the stage's summary deliverable (`code-summary.md` for Code Generation,
`build-and-test-summary.md` for Build and Test), and passes through every other
deliverable. It scans the project's `*.spec.ts` / `*.test.ts` files (skipping
`node_modules`, build output, coverage, `.angular`, `.git` and the `aidlc`
record) and reports each line that switches a test off or makes it pass by force:

- `.skip(`, `.only(`, `.fixme(` on `describe` / `it` / `test`
- `xit(`, `xdescribe(`, `fit(`, `fdescribe(`
- `waitForTimeout(` (a fixed sleep instead of a web-first assertion)
- `force: true` (a click that ignores actionability)

and each assertion that cannot fail, read from the code with comments and
strings blanked (a small scanner, not a TypeScript parser):

- an assertion inside a `try` whose `catch` does not rethrow;
- an assertion followed by `.catch(`;
- code behind `if (false)`, `if (0)` and the like;
- a `return` before the assertions of a test body;
- a test (`it(` / `test(`) whose body has no assertion (`expect…`, `assert…`,
  `verify…`, `should…`).

A line that carries `angular-test-integrity: allow` is still reported, with a
note: the agent that writes the test can write the marker too, so it does not
clear the finding. Whether to keep such a line is the person's call at the gate.

Findings come back to the agent before the gate, as every advisory gate check
does, so the agent fixes the test, not the expectation.
