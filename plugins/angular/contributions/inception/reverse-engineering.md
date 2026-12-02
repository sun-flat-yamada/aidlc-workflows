---
target: reverse-engineering
plugin: angular
fragments:
  - anchor: after-step:2
    order: 100
---

## fragment: after-step:2

### Step 2a (angular): Angular workspace facts from the Angular CLI

For a scanned repository with an `angular.json`, and when the `angular-cli`
MCP server is available (added with `{{INVOKE}} angular-mcp`; it runs the
repository's own Angular CLI on this machine, read-only and offline, or, for an
Angular CLI older than 20.2, a pinned newer CLI as a bridge), brief the
developer to take the workspace facts from it rather than inferring them:

- `list_projects`: every application and library, its type, root, source root
  and selector prefix. Record them in the scan results as the project map.
- `onpush_zoneless_migration`, called on the main application's source root:
  which components are not yet `OnPush` or still depend on zone.js. Record the
  result as change-detection debt, a fact about the code, not a task.
  Skip it when `list_projects` reports a `frameworkVersion` below 20 (the
  bridge): its advice is written for current Angular.

Without the server, the developer reads `angular.json` and the components
directly. Either way, run `{{INVOKE}} angular-env` in the repository and
record its result in the scan results as the Angular environment: the Angular,
TypeScript and Node.js versions (and the project's Node pin), the unit-test,
E2E and lint runners, the build, lint and unit-test-with-coverage commands,
and the Angular APIs that version has. Construction works from this record,
so an Angular 12 project is planned and built with Angular 12 code on the
Node.js Angular 12 needs. A warning it prints (Node on PATH outside the range,
installed packages not matching `package.json`) goes into the record as a
fact for the person, not a task to fix.
