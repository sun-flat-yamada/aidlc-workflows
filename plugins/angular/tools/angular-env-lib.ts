// angular-env-lib.ts — what an Angular workspace's versions allow (angular plugin).
//
// Read-only. Shared by the `aidlc angular-env` command and the angular doctor
// check. It answers, from files only (and `node --version` on PATH): which
// Angular and TypeScript the project is on, which Node.js that Angular needs,
// which Node the project pins, which test runner, E2E runner and linter its
// angular.json wires, which Angular APIs exist in that version, and the exact
// build / lint / unit-test-with-coverage commands. Old projects (Angular 12 on
// Node 12/14) are the reason: the house rules name APIs that came in 14-17.3.
//
// AI-DLC's own tools run on bun, so switching the project's Node (nvm, volta,
// fnm) never affects them. Self-contained: a plugin tool must not import a
// core tool.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------- versions

export type Version = [number, number, number];

export function parseVersion(text: string): Version | null {
  const m = /^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(text);
  if (!m) return null;
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
}

export function compare(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

export function formatVersion(v: Version): string {
  return v.join(".");
}

type Comparator = { op: ">=" | ">" | "<=" | "<" | "="; v: Version };

// One comparator token of a node-semver range, expanded to plain comparators.
// Supports ^, ~, >=, >, <=, <, =, bare versions and x-ranges (14, 14.x, 14.15.*, *).
function expandToken(token: string): Comparator[] | null {
  const m = /^(\^|~|>=|<=|>|<|=)?\s*v?(\*|x|X|\d+)(?:\.(\*|x|X|\d+))?(?:\.(\*|x|X|\d+))?(?:[-+][0-9A-Za-z.-]*)?$/.exec(token);
  if (!m) return null;
  const op = m[1] ?? "";
  const wild = (p: string | undefined) => p === undefined || p === "*" || p === "x" || p === "X";
  if (wild(m[2])) return [];
  const major = Number(m[2]);
  const minorWild = wild(m[3]);
  const patchWild = wild(m[4]);
  const minor = minorWild ? 0 : Number(m[3]);
  const patch = patchWild ? 0 : Number(m[4]);
  const base: Version = [major, minor, patch];
  const partialUpper: Version = minorWild ? [major + 1, 0, 0] : [major, minor + 1, 0];
  switch (op) {
    case "^": {
      const upper: Version = major > 0 ? [major + 1, 0, 0] : minor > 0 || minorWild ? partialUpper : [0, 0, patch + 1];
      return [{ op: ">=", v: base }, { op: "<", v: upper }];
    }
    case "~":
      return [{ op: ">=", v: base }, { op: "<", v: minorWild ? [major + 1, 0, 0] : [major, minor + 1, 0] }];
    case ">=":
    case "<":
      return [{ op, v: base }];
    case ">":
      return patchWild ? [{ op: ">=", v: partialUpper }] : [{ op: ">", v: base }];
    case "<=":
      return patchWild ? [{ op: "<", v: partialUpper }] : [{ op: "<=", v: base }];
    default:
      return patchWild ? [{ op: ">=", v: base }, { op: "<", v: partialUpper }] : [{ op: "=", v: base }];
  }
}

// A range is a list of alternatives (`||`), each a list of comparators.
export function parseRange(range: string): Comparator[][] | null {
  const sets: Comparator[][] = [];
  for (const alt of range.split("||")) {
    let text = alt.trim();
    // Hyphen range: "1.2.3 - 2.3.4".
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(text);
    if (hyphen) text = `>=${hyphen[1]} <=${hyphen[2]}`;
    const tokens = text.replace(/(\^|~|>=|<=|>|<|=)\s+/g, "$1").split(/\s+/).filter(Boolean);
    const set: Comparator[] = [];
    for (const token of tokens.length ? tokens : ["*"]) {
      const expanded = expandToken(token);
      if (!expanded) return null;
      set.push(...expanded);
    }
    sets.push(set);
  }
  return sets;
}

export function satisfies(version: Version, range: string): boolean | null {
  const sets = parseRange(range);
  if (!sets) return null;
  return sets.some((set) =>
    set.every(({ op, v }) => {
      const c = compare(version, v);
      return op === ">=" ? c >= 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : op === "<" ? c < 0 : c === 0;
    }),
  );
}

// The lowest version a dependency range allows ("^12.2.0" -> 12.2.0, "~12.2" -> 12.2.0).
export function minVersion(range: string): Version | null {
  const sets = parseRange(range);
  if (!sets) return null;
  let best: Version | null = null;
  for (const set of sets) {
    const lows = set.filter((c) => c.op === ">=" || c.op === "=").map((c) => c.v);
    const low = lows.length ? lows.reduce((a, b) => (compare(a, b) >= 0 ? a : b)) : null;
    if (low && (!best || compare(low, best) < 0)) best = low;
  }
  return best;
}

// ------------------------------------------------- Angular compatibility table

// Node.js and TypeScript ranges per Angular major, from angular.dev's "Version
// compatibility" reference, checked through Angular 22. This is the first
// source: the packages' own `engines` fields leave the top open (Angular 12's
// says "^12.14.1 || >=14.0.0", yet it does not build on Node 17+), so they are
// used only for a major the table does not know.
export const NODE_BY_ANGULAR: Record<number, { node: string; typescript: string }> = {
  12: { node: "^12.14.0 || ^14.15.0", typescript: ">=4.2.3 <4.4.0" },
  13: { node: "^12.20.0 || ^14.15.0 || ^16.10.0", typescript: ">=4.4.3 <4.7.0" },
  14: { node: "^14.15.0 || ^16.10.0", typescript: ">=4.6.2 <4.9.0" },
  15: { node: "^14.20.0 || ^16.13.0 || ^18.10.0", typescript: ">=4.8.2 <5.0.0" },
  16: { node: "^16.14.0 || ^18.10.0", typescript: ">=4.9.3 <5.2.0" },
  17: { node: "^18.13.0 || ^20.9.0", typescript: ">=4.9.3 <5.5.0" },
  18: { node: "^18.19.1 || ^20.11.1 || ^22.0.0", typescript: ">=5.4.0 <5.6.0" },
  19: { node: "^18.19.1 || ^20.11.1 || ^22.0.0", typescript: ">=5.5.0 <5.9.0" },
  20: { node: "^20.19.0 || ^22.12.0 || ^24.0.0", typescript: ">=5.8.0 <6.0.0" },
  21: { node: "^20.19.0 || ^22.12.0 || ^24.0.0", typescript: ">=5.9.0 <6.0.0" },
  22: { node: "^22.22.3 || ^24.15.0 || >=26.0.0", typescript: ">=6.0.0 <6.1.0" },
};

// Angular APIs the house rules name, with the first version where a project
// should use them (stable, or the release that completed the set).
export const FEATURES: { id: string; since: Version; use: string; before: string }[] = [
  { id: "inject", since: [14, 0, 0], use: "`inject()`", before: "constructor injection" },
  { id: "typedForms", since: [14, 0, 0], use: "typed Reactive Forms (`FormControl<T>`, `NonNullableFormBuilder`)", before: "untyped `FormGroup` / `FormControl`" },
  { id: "standalone", since: [15, 0, 0], use: "standalone components", before: "components declared in an `NgModule`" },
  { id: "loadComponent", since: [15, 0, 0], use: "routes with `loadComponent`", before: "lazy routes with `loadChildren` to an `NgModule`" },
  { id: "provideHttpClient", since: [15, 0, 0], use: "`provideHttpClient()` / `provideHttpClientTesting()`", before: "`HttpClientModule` / `HttpClientTestingModule`" },
  { id: "signals", since: [17, 0, 0], use: "`signal` / `computed` for state", before: "component fields, RxJS `BehaviorSubject` and the `async` pipe" },
  { id: "controlFlow", since: [17, 0, 0], use: "built-in control flow (`@if`, `@for` with `track`)", before: "`*ngIf` / `*ngFor` with `trackBy`" },
  { id: "signalIO", since: [19, 0, 0], use: "`input()` / `output()` functions (stable from 19.0; developer preview in 17.3–18)", before: "`@Input()` / `@Output()` decorators" },
  { id: "standaloneDefault", since: [19, 0, 0], use: "omit `standalone: true` (default since Angular 19)", before: "explicit `standalone: true` on standalone components" },
  { id: "takeUntilDestroyed", since: [19, 0, 0], use: "`takeUntilDestroyed()` / `DestroyRef` (stable from 19.0; developer preview in 16–18)", before: "manual `Subject` + `takeUntil(this.destroy$)` in `ngOnDestroy`" },
  { id: "rxjsInterop", since: [20, 0, 0], use: "`toSignal()` / `toObservable()` (`@angular/core/rxjs-interop`; stable from 20.0, developer preview in 16–19)", before: "manual subscriptions or the `async` pipe" },
];

// LTS codenames nvm accepts in .nvmrc ("lts/fermium").
const LTS_CODENAMES: Record<string, number> = {
  argon: 4, boron: 6, carbon: 8, dubnium: 10, erbium: 12, fermium: 14, gallium: 16, hydrogen: 18, iron: 20, jod: 22, krypton: 24,
};

// --------------------------------------------------------------- the report

export interface NodePin {
  source: string;
  value: string;
  fits: boolean | null; // null: cannot be judged (alias such as "lts/*", or no required range)
}

export interface AngularEnv {
  angularWorkspace: boolean;
  angular: { version: string | null; major: number | null; source: "installed" | "package.json" | "none" };
  typescript: { version: string | null; required: string | null; fits: boolean | null };
  node: {
    required: string | null;
    requiredSource: "Angular compatibility table" | "installed @angular/core engines" | "unknown";
    pins: NodePin[];
    onPath: string | null;
    onPathFits: boolean | null;
    recommended: string | null;
  };
  tests: { unit: string; e2e: string; lint: string };
  commands: { build: string; lint: string | null; unitWithCoverage: string };
  features: { id: string; available: boolean; use: string }[];
  warnings: string[];
}

function readJson(file: string): Record<string, unknown> | null {
  if (!existsSync(file)) return null;
  try {
    const value = JSON.parse(readFileSync(file, "utf-8"));
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function readText(file: string): string | null {
  if (!existsSync(file)) return null;
  try {
    return readFileSync(file, "utf-8");
  } catch {
    return null;
  }
}

function dependencyRange(pkg: Record<string, unknown> | null, name: string): string | null {
  if (!pkg) return null;
  return str(obj(pkg.dependencies)[name]) ?? str(obj(pkg.devDependencies)[name]) ?? str(obj(pkg.peerDependencies)[name]);
}

// Whether a pinned Node (an exact version, a major such as "14", or an LTS
// codename) is inside the required range. A bare major is judged by its
// latest release, the one nvm/fnm/volta install for it.
export function pinFits(value: string, required: string | null): boolean | null {
  if (!required) return null;
  const raw = value.trim().toLowerCase();
  const codename = /^lts\/([a-z]+)$/.exec(raw);
  if (codename) {
    const major = LTS_CODENAMES[codename[1]];
    return major === undefined ? null : satisfies([major, 999, 999], required);
  }
  if (/^v?\d+(\.\d+){2}$/.test(raw)) return satisfies(parseVersion(raw) as Version, required);
  const partial = /^v?(\d+)(?:\.(\d+))?$/.exec(raw);
  if (partial) return satisfies([Number(partial[1]), partial[2] === undefined ? 999 : Number(partial[2]), 999], required);
  // A range in engines/volta: fits when its lowest version does.
  const low = minVersion(raw);
  return low ? satisfies(low, required) : null;
}

export function recommendNode(required: string | null): string | null {
  if (!required) return null;
  for (let major = 30; major >= 4; major -= 2) if (satisfies([major, 999, 999], required)) return String(major);
  return null;
}

function nodePins(projectDir: string, pkg: Record<string, unknown> | null): { source: string; value: string }[] {
  const pins: { source: string; value: string }[] = [];
  for (const file of [".nvmrc", ".node-version"]) {
    const value = readText(join(projectDir, file))?.split(/\r?\n/)[0]?.trim();
    if (value) pins.push({ source: file, value });
  }
  const toolVersions = readText(join(projectDir, ".tool-versions"));
  const asdf = toolVersions ? /^\s*nodejs\s+(\S+)/m.exec(toolVersions) : null;
  if (asdf) pins.push({ source: ".tool-versions", value: asdf[1] });
  const engines = str(obj(pkg?.engines).node);
  if (engines) pins.push({ source: "package.json engines.node", value: engines });
  const volta = str(obj(pkg?.volta).node);
  if (volta) pins.push({ source: "package.json volta.node", value: volta });
  return pins;
}

function defaultNodeOnPath(projectDir: string): string | null {
  const result = spawnSync("node", ["--version"], { cwd: projectDir, encoding: "utf-8", timeout: 10_000, shell: process.platform === "win32" });
  return result.status === 0 ? str(result.stdout) : null;
}

function architectOf(angularJson: Record<string, unknown> | null): Record<string, unknown> {
  const projects = obj(angularJson?.projects);
  const names = Object.keys(projects);
  const preferred = str(angularJson?.defaultProject);
  const app =
    (preferred && projects[preferred] ? preferred : null) ??
    names.find((n) => obj(projects[n]).projectType === "application") ??
    names[0];
  if (!app) return {};
  const project = obj(projects[app]);
  return obj(project.architect ?? project.targets);
}

function builderOf(architect: Record<string, unknown>, target: string): string | null {
  return str(obj(architect[target]).builder);
}

export interface EnvOptions {
  nodeOnPath?: (projectDir: string) => string | null;
}

export function inspect(projectDir: string, options: EnvOptions = {}): AngularEnv {
  const pkg = readJson(join(projectDir, "package.json"));
  const angularJson = readJson(join(projectDir, "angular.json"));
  const warnings: string[] = [];

  // Angular: what is installed wins over what package.json allows.
  const installedCore = readJson(join(projectDir, "node_modules", "@angular", "core", "package.json"));
  const installedVersion = str(installedCore?.version);
  const declaredRange = dependencyRange(pkg, "@angular/core");
  let angularVersion: Version | null = null;
  let source: AngularEnv["angular"]["source"] = "none";
  if (installedVersion && parseVersion(installedVersion)) {
    angularVersion = parseVersion(installedVersion);
    source = "installed";
  } else if (declaredRange) {
    angularVersion = minVersion(declaredRange);
    source = angularVersion ? "package.json" : "none";
  }
  const major = angularVersion ? angularVersion[0] : null;
  if (installedVersion && declaredRange && satisfies(parseVersion(installedVersion) as Version, declaredRange) === false) {
    warnings.push(`node_modules has @angular/core ${installedVersion}, outside package.json's ${declaredRange}; reinstall the project's dependencies (npm ci) before building.`);
  }

  // Node.js the Angular version needs.
  const table = major !== null ? NODE_BY_ANGULAR[major] : undefined;
  const enginesNode = str(obj(installedCore?.engines).node);
  let required: string | null = null;
  let requiredSource: AngularEnv["node"]["requiredSource"] = "unknown";
  if (table) {
    required = table.node;
    requiredSource = "Angular compatibility table";
  } else if (enginesNode && parseRange(enginesNode)) {
    required = enginesNode;
    requiredSource = "installed @angular/core engines";
    warnings.push(`Angular ${major} is newer than the built-in compatibility table; the Node.js range is @angular/core's own engines field, which may leave the top open. Check angular.dev/reference/versions.`);
  } else if (major !== null) {
    warnings.push(`Angular ${major} is not in the built-in compatibility table; install the dependencies so the required Node.js range is read from @angular/core itself, or check angular.dev/reference/versions.`);
  }

  const pins: NodePin[] = nodePins(projectDir, pkg).map((p) => ({ ...p, fits: pinFits(p.value, required) }));
  for (const pin of pins) {
    if (pin.fits === false) warnings.push(`${pin.source} says Node ${pin.value}, but Angular ${major} needs ${required}.`);
  }

  const onPath = (options.nodeOnPath ?? defaultNodeOnPath)(projectDir);
  const onPathVersion = onPath ? parseVersion(onPath) : null;
  const onPathFits = onPathVersion && required ? satisfies(onPathVersion, required) : null;
  const pinned = pins.find((p) => p.fits === true && (p.source === ".nvmrc" || p.source === ".node-version" || p.source === ".tool-versions"));
  const recommended = pinned ? pinned.value : recommendNode(required);
  if (onPathFits === false) {
    const how = pinned ? `switch with the project's pin (${pinned.source}: ${pinned.value}, e.g. \`nvm use\`)` : `switch to Node ${recommended ?? "in that range"} (nvm, fnm, volta)`;
    let line = `node on PATH is ${onPath}, outside the ${required} that Angular ${major} needs: ${how} before any npm or ng command.`;
    if (major !== null && major <= 13 && onPathVersion && onPathVersion[0] >= 17) {
      line += " On this Node the build fails with ERR_OSSL_EVP_UNSUPPORTED; that is this mismatch, not a code defect.";
    }
    warnings.push(line);
  }

  // TypeScript.
  const installedTs = str(readJson(join(projectDir, "node_modules", "typescript", "package.json"))?.version);
  const tsRange = dependencyRange(pkg, "typescript");
  const tsVersion = installedTs ?? (tsRange ? (minVersion(tsRange) ? formatVersion(minVersion(tsRange) as Version) : null) : null);
  const tsRequired = table?.typescript ?? null;
  const tsFits = tsVersion && tsRequired ? satisfies(parseVersion(tsVersion) as Version, tsRequired) : null;
  if (tsFits === false) warnings.push(`TypeScript ${tsVersion} is outside the ${tsRequired} that Angular ${major} supports.`);

  // Runners and commands, from the builders angular.json wires.
  const architect = architectOf(angularJson);
  const testBuilder = builderOf(architect, "test");
  const lintBuilder = builderOf(architect, "lint");
  const e2eBuilder = builderOf(architect, "e2e");
  const deps = { ...obj(pkg?.dependencies), ...obj(pkg?.devDependencies) };

  let unit = "unknown";
  let unitCmd = "the project's own test script with coverage (no `test` target in angular.json)";
  if (testBuilder?.endsWith(":karma")) {
    unit = "Karma + Jasmine";
    unitCmd = "npx ng test --watch=false --code-coverage";
  } else if (testBuilder === "@angular/build:unit-test") {
    unit = "@angular/build:unit-test (Vitest by default)";
    unitCmd = "npx ng test --no-watch --coverage";
  } else if (testBuilder?.includes("jest")) {
    unit = `Jest (${testBuilder})`;
    unitCmd = "npx ng test --coverage";
  } else if (testBuilder) {
    unit = testBuilder;
    unitCmd = "npx ng test (add the coverage flag this builder takes)";
  } else if ("vitest" in deps || "@analogjs/vitest-angular" in deps) {
    unit = "Vitest (outside the Angular CLI)";
    unitCmd = "npx vitest run --coverage";
  } else if ("jest" in deps) {
    unit = "Jest (outside the Angular CLI)";
    unitCmd = "npx jest --coverage";
  }

  const hasPlaywrightConfig = [
    "playwright.config.ts",
    "playwright.config.js",
    "playwright.config.mjs",
    join("acceptance", "playwright.config.ts"),
    join("acceptance", "playwright.config.js"),
    join("acceptance", "playwright.config.mjs"),
  ].some((p) => existsSync(join(projectDir, p)));

  let e2e = "none configured";
  if (e2eBuilder?.includes("protractor")) e2e = "Protractor (deprecated since Angular 12; keep it, do not migrate inside a feature)";
  else if (e2eBuilder?.includes("cypress") || "cypress" in deps) e2e = "Cypress";
  else if ("@playwright/test" in deps || hasPlaywrightConfig) e2e = "Playwright";
  else if (e2eBuilder) e2e = e2eBuilder;

  let lint = "none configured";
  let lintCmd: string | null = null;
  if (lintBuilder?.includes("tslint")) {
    lint = "TSLint (deprecated; keep it, do not migrate inside a feature)";
    lintCmd = "npx ng lint";
  } else if (lintBuilder) {
    lint = lintBuilder.includes("eslint") ? "ESLint (angular-eslint)" : lintBuilder;
    lintCmd = "npx ng lint";
  } else if (str(obj(pkg?.scripts).lint)) {
    lint = "the project's lint script";
    lintCmd = "npm run lint";
  }

  const features = FEATURES.map((f) => ({
    id: f.id,
    available: angularVersion !== null && compare(angularVersion, f.since) >= 0,
    use: angularVersion !== null && compare(angularVersion, f.since) >= 0 ? f.use : `${f.before} (${f.use} only from Angular ${f.since[0]}.${f.since[1]})`,
  }));

  return {
    angularWorkspace: angularJson !== null || existsSync(join(projectDir, "nx.json")),
    angular: { version: angularVersion ? (installedVersion ?? formatVersion(angularVersion)) : null, major, source },
    typescript: { version: tsVersion, required: tsRequired, fits: tsFits },
    node: { required, requiredSource, pins, onPath, onPathFits, recommended },
    tests: { unit, e2e, lint },
    commands: { build: "npx ng build", lint: lintCmd, unitWithCoverage: unitCmd },
    features,
    warnings,
  };
}

export function renderEnv(env: AngularEnv): string {
  const lines: string[] = [];
  const a = env.angular;
  lines.push(`Angular: ${a.version ?? "unknown"}${a.source === "package.json" ? " (lowest version package.json allows; dependencies not installed)" : ""}`);
  lines.push(`TypeScript: ${env.typescript.version ?? "unknown"}${env.typescript.required ? ` (Angular ${a.major} supports ${env.typescript.required})` : ""}`);
  const n = env.node;
  lines.push(`Node.js needed: ${n.required ?? "unknown"}${n.required ? ` (from ${n.requiredSource})` : ""}`);
  for (const pin of n.pins) lines.push(`  pinned by ${pin.source}: ${pin.value}${pin.fits === false ? "  <- outside the needed range" : ""}`);
  lines.push(`  node on PATH: ${n.onPath ?? "not found"}${n.onPathFits === false ? "  <- outside the needed range" : n.onPathFits ? " (fits)" : ""}`);
  if (n.recommended) lines.push(`  use: Node ${n.recommended}`);
  lines.push(`Unit tests: ${env.tests.unit}`, `E2E: ${env.tests.e2e}`, `Lint: ${env.tests.lint}`);
  lines.push("Commands (run with the Node above):");
  lines.push(`  build: ${env.commands.build}`);
  lines.push(`  lint: ${env.commands.lint ?? "none configured; do not add a linter inside a feature"}`);
  lines.push(`  unit tests with coverage: ${env.commands.unitWithCoverage}`);
  lines.push("Write code with:");
  for (const f of env.features) lines.push(`  - ${f.use}`);
  if (env.warnings.length) {
    lines.push("Warnings:");
    for (const w of env.warnings) lines.push(`  ! ${w}`);
  }
  return `${lines.join("\n")}\n`;
}
