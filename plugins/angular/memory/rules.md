## Angular house rules

- Follow the Angular version, build tool and test runner the project already uses; never upgrade or swap them as part of a feature.
- Run the project's npm and `ng` commands on the Node.js its Angular version needs (`aidlc angular-env` reads it from the project and says whether the `node` on PATH fits; switch with the project's pin such as `nvm use`). A build that fails because Node is outside that range is an environment problem: switch Node, do not change code, dependencies or `NODE_OPTIONS` for it. AI-DLC's own tools run on bun and are not affected by the switch.
- Write with the Angular APIs the project's version has, as `aidlc angular-env` lists them: from Angular 17.3, standalone components, `inject()`, signals and `computed` for state, `input()` / `output()` functions and built-in control flow (`@if`, `@for` with `track`); in older versions their predecessors (components declared in the feature's `NgModule`, constructor injection, fields and RxJS with the `async` pipe, `@Input()` / `@Output()`, `*ngIf` / `*ngFor` with `trackBy`, lazy routes with `loadChildren`, `HttpClientTestingModule`), matching the code around them. Never mix in an API the version lacks. `ChangeDetectionStrategy.OnPush` in every version. When the project is zoneless, keep it zoneless.
- REST calls go through the project's own API client wrapper and its typed error, never a feature-level `HttpClient`, when such a wrapper exists. One API service per resource, one method per OpenAPI `operationId`.
- Reuse before you write: a shared service, component or token that already exists is imported, not copied or edited.
- Every element a test or a binding refers to carries `data-ui-id="<ui-id>"`, exactly once per screen; tests select elements by that attribute only.
- UI texts (labels, messages) are copied verbatim from the design or the binding table; nothing is invented.

## Inputs that disagree

- The UI binding table decides behaviour (what an element triggers, states, error handling), the design HTML/CSS decides presentation, the OpenAPI document decides the wire format. Record any gap as an assumption in the plan instead of guessing.

## Shared wiring files are append-only

- Route tables, app config providers and menu lists are edited by appending lines; existing lines are never removed, reordered or rewritten in a feature change.

## Tests are not weakened

- Never `.skip`, `.only`, `xit`, `xdescribe`, `fit`, `fdescribe` or `test.fixme`; never lower a coverage threshold; never add `eslint-disable` to get past lint.
- An expected value that comes from a human-written acceptance case is right by definition: fix the code, or the test's selector or waiting, never the expectation.
