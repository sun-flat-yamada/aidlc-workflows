# Angular Implementation Guide (angular plugin)

How to turn a Unit's design into Angular code an agent gets right the first
time. Applies when the workspace has an `angular.json` (or an Nx workspace with
Angular projects). The project's own conventions win where they differ.

## The project's Angular version decides the APIs

Run `aidlc angular-env` first (or read the Angular environment the reverse
engineering recorded). It says the Angular, TypeScript and Node.js versions,
the commands to run and which APIs exist. The steps below are written for
Angular 17.3 and later; in an older project use the left column's
predecessor, the way the surrounding code does, and never an API the version
lacks:

| From | Use | Before that version |
| --- | --- | --- |
| 14.0 | `inject()`; typed Reactive Forms (`FormControl<T>`, `NonNullableFormBuilder`) | Constructor injection; untyped `FormGroup` / `FormControl` |
| 15.0 | Standalone components; routes with `loadComponent`; `provideHttpClient()` / `provideHttpClientTesting()` | Components declared in the feature's `NgModule`; `loadChildren` to that module; `HttpClientModule` / `HttpClientTestingModule` |
| 17.0 | `signal` / `computed`; `@if`, `@for` with `track` | Component fields, RxJS (`BehaviorSubject`, the `async` pipe); `*ngIf`, `*ngFor` with `trackBy` |
| 19.0 | `input()` / `output()` (stable; developer preview in 17.3–18); omit `standalone: true` (default); `takeUntilDestroyed()` / `DestroyRef` (stable; developer preview in 16–18) | `@Input()` / `@Output()`; explicit `standalone: true` on standalone components; manual `Subject` + `takeUntil(this.destroy$)` in `ngOnDestroy` |
| 20.0 | `toSignal()` / `toObservable()` from `@angular/core/rxjs-interop` (stable; developer preview in 16–19) | Manual subscriptions or the `async` pipe |

Run every npm and `ng` command on the Node.js that `angular-env` names (an
Angular 12 project needs Node 12.14+ or 14.15+, not the Node 20+ a newer
machine has). If the `node` on PATH is outside the range, switch with the
project's pin (`nvm use`, `fnm use`, volta) before building; never change
code, dependencies or `NODE_OPTIONS` to get past a Node mismatch.

## Inputs and who decides what

| Input | Decides |
| --- | --- |
| Mock-up HTML/CSS (Refined Mockups or the team's design files) | Structure, texts, classes, look |
| API contract (OpenAPI or `contract-summary.md`) | Paths, methods, request and response types, error codes |
| `## UI Bindings` in `frontend-components.md` | Which element calls which operation, request mapping, response to display, states, error handling |

Each kind of information has one owner and the owners are linked by stable IDs
(`data-ui-id`, `operationId`, requirement and case IDs), not by prose. When two
inputs disagree, follow the owner above and record the disagreement as an
assumption.

## Per screen

1. **Types and API service.** `<resource>.model.ts` with interfaces from the
   contract schemas; `<resource>-api.ts` with one method per operation, built on
   the project's API client wrapper (never a feature-level `HttpClient`), so
   errors arrive as the project's typed error.
2. **Page component.** `<feature>-page.ts`, standalone, `OnPush`, `inject()`
   (before Angular 15: declared in the feature module, constructor injection).
   - The template reproduces the mock-up's structure, texts and classes; copy
     the mock-up CSS into the component styles, keeping design tokens. Every
     `data-ui-id` of the mock-up appears exactly once.
   - State is a `signal` over the declared states, starting at `initial`;
     `onEnter` runs on init.
   - `bind` maps to a form control, `validate` to a validator,
     `enabledWhen` / `visibleWhen` to `computed` signals.
   - `on` actions call the API method with the `request` mapping, set the
     pending `transition`, then apply `success` or the `errors.<kind>` /
     `errors.default` outcome. `show: fieldErrors` shows each field error under
     its field.
   - `source` with `poll` polls while the screen is shown and stops on destroy;
     `map` turns a value into a CSS class or label.
   - Built-in control flow (`@if`, `@for` with `track`), not `*ngIf` / `*ngFor`
     (before Angular 17: `*ngIf` / `*ngFor` with `trackBy`; before signals, the
     state is a field or a `BehaviorSubject` read with the `async` pipe).
3. **Wiring (append-only).** Add the route with `loadComponent` (before
   Angular 15: `loadChildren` to the feature module), and a menu
   entry when the requirements ask for one, by appending lines.
4. **Unit tests next to each file** (`<name>.spec.ts`).
   - API service: every operation, the request body, each error kind.
   - Page: initial load, each action's success path, each bound error kind,
     validation, `enabledWhen` / `visibleWhen`, polling start and stop. Query
     by `[data-ui-id="..."]`. In a zoneless app, `await fixture.whenStable()`
     after each change.
   - HTTP through `provideHttpClient()` and `provideHttpClientTesting()`
     (before Angular 15: `HttpClientTestingModule`), asserting with
     `HttpTestingController` (`expectOne`, `flush`, `verify`). In a Karma +
     Jasmine project, use Jasmine's API (`jasmine.createSpyObj`, `spyOn`),
     not Jest's or Vitest's.
   - Replace device or platform services with small fakes in `providers`.

## Verify until green

Run the project's build, lint and unit tests with coverage after each file
set, with the commands `angular-env` prints (or their `npm run` wrappers): the
coverage flag depends on the test builder (Karma:
`ng test --watch=false --code-coverage`; `@angular/build:unit-test`:
`ng test --no-watch --coverage`), and Angular 12 and later have no lint
builder unless the project added one (angular-eslint), in which case there is
no lint step to run. Default thresholds: statements 80, branches 70,
functions 80, lines 80.

## Never

- Edit a Reuse-zone file, or remove or reorder a line in an Append-only file.
- Invent an operation, field or text that is not in the inputs.
- Skip or focus tests (`.skip`, `.only`, `xit`, `fit`), lower a threshold, or
  add `eslint-disable` to pass lint.
- Upgrade Angular, TypeScript or the test runner as part of a feature: Angular
  pins the TypeScript minor, so they move together in a change of their own.

## The Angular CLI MCP server

The server needs Angular CLI 20.2 or later; an older project (Angular 12, for
example) has no such server and works from `angular-env`, this guide and its
own code.

When the project has the `angular-cli` MCP server (added by the person with
`aidlc angular-mcp`), it runs the project's own Angular CLI on this machine,
read-only and offline. Use it for facts the CLI knows better than a general
guide:

| Tool | Use it to |
| --- | --- |
| `list_projects` | Find the workspace (`angular.json` path), the application or library a Unit belongs to, its source root and the Angular version; call it first |
| `get_best_practices` | With the workspace path from `list_projects`, read the best-practices guide for the installed Angular version before planning or writing code; where it differs from this guide, it wins. Skip it when the server runs from a newer CLI than the project's own Angular (a bridge for a project older than 20.2): its guide is then for a newer Angular than the project's |
| `onpush_zoneless_migration` | See which components are not yet `OnPush` or depend on zone.js, before touching change detection |

For a project whose Angular CLI is older than 20.2, the person can add the
server as a bridge (`aidlc angular-mcp --bridge`): a pinned newer CLI that
reads the same workspace. `list_projects` then reports a `frameworkVersion`
below 20. Use `list_projects` only: `get_best_practices` returns the guide for
current Angular and `onpush_zoneless_migration` advises APIs the project does
not have, so this guide and the project's own code decide how to write it.

Builds, tests and the dev server are still run with the project's own commands,
so their output is the stage's evidence. Without the server, this guide and the
project's code are the sources.
