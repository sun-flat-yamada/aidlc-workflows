## Angular verification loop

- After each generated file set, run the project's build, lint and unit-test-with-coverage commands on the Node.js the project's Angular needs, and repeat until all pass. Take the commands from `aidlc angular-env` (or the `npm run` scripts that wrap them): the coverage flag depends on the test builder (Karma: `ng test --watch=false --code-coverage`; `@angular/build:unit-test`: `ng test --no-watch --coverage`), and a project with no lint target has no lint step.
- Default coverage thresholds unless the team set others: statements 80, branches 70, functions 80, lines 80.
- Unit tests sit next to the file they test (`<name>.spec.ts`), query elements by `[data-ui-id="..."]`, and cover for every API call the success path, each error kind the binding table handles, and the resulting screen state.
