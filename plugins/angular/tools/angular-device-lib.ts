// angular-device-lib.ts — the device model check (angular plugin).
//
// A device-control GUI has two state machines: the screen's (the `## UI Bindings`
// table) and the device's. The device model (`device-model.yaml`, written by
// people) holds the second one: the device states and where the GUI reads them,
// the commands (one per OpenAPI `operationId`) with the device states each is
// allowed in, the safety rules (`SAF-*`: interlocks, confirmations, emergency
// stop, stale data, ...), the error table and the timing limits. Prose safety
// rules are passed over by the agent that implements them; this check makes
// each one traceable to a gate on the screen and to an acceptance case.
//
// Levels, each run only when its counterpart is given (else `not_checked`):
//   1. the model itself (ids, states, transitions, references, kinds, durations)
//   2. the API contract (commands and the state source are operations; the state
//      path is in the response; the error table's HTTP codes are declared)
//   3. the UI Bindings tables (a restricted command is called only from an element
//      gated by `enabledWhen` on `device.`; a confirmed command has a confirm
//      dialog with confirming and cancelling elements; the emergency command is
//      not gated; every command is bound or marked `ui: none`; a table still
//      carrying `x-review` marks is a draft)
//   4. the converted acceptance cases (`angular-acceptance-cases.json`): every
//      safety rule is verified by a case; every command is asserted by a case's
//      expected request)
// Self-contained apart from its sibling plugin libraries; YAML via Bun.YAML.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { type CheckResult, type Finding, type Operation, operationsOf, parseYaml, propertiesOf, requestMatches, schemaHasPath } from "./angular-bindings-lib.ts";
import { reviewMarks } from "./angular-openapi-lib.ts";

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const STATE = /^[a-z][a-z0-9-]*$/;
const OPERATION = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SAFETY_ID = /^[A-Z][A-Z0-9]*-[A-Za-z0-9][A-Za-z0-9-]*$/;
const DURATION = /^\d+(ms|s|min)$/;
const JSON_PATH = /^\$(\.[A-Za-z_][\w]*)*$/;
export const SAFETY_KINDS = ["interlock", "confirm", "limit", "emergency", "stale", "permission", "lockout", "other"] as const;
const CONFIRM = new Set(["required", "none"]);
const PRIORITY = new Set(["normal", "emergency"]);

export interface DeviceCommand {
  operationId: string;
  allowedIn: string[] | "any";
  confirm: "required" | "none";
  priority: "normal" | "emergency";
  safety: string[];
  requirements: string[];
  ui: "none" | undefined;
}

export interface DeviceModel {
  device: string;
  apiSpecs: string[];
  states: string[];
  stateSource: { call: string; path?: string; poll?: string } | null;
  commands: Map<string, DeviceCommand>;
  safety: Map<string, { kind: string; statement: string; requirements: string[] }>;
  errors: Map<string, { http: string[]; codes: string[]; message?: string }>;
}

export interface BindingsTable {
  file: string;
  raw: unknown;
}

export interface CasesFile {
  cases?: { id?: unknown; requirements?: unknown; notes?: unknown; title?: unknown; conditions?: unknown; expectedApi?: unknown; mockApi?: unknown }[];
}

export interface DeviceCheckInput {
  model: unknown;
  projectDir: string;
  modelFile: string;
  bindings: BindingsTable[];
  cases: CasesFile | null;
}

/** Where a command is called from a screen, for the matrix and for level 3. */
export interface CommandUse {
  table: string;
  screen: string;
  element: string;
  event: string;
}

export interface DeviceCheckOutput {
  result: CheckResult;
  model: DeviceModel | null;
  operations: Map<string, Operation>;
  uses: Map<string, CommandUse[]>;
  safetyCases: Map<string, string[]>;
  commandCases: Map<string, string[]>;
  /** The cancel notices the UI Bindings send, by the command whose confirmation they answer. */
  cancelNotices: Map<string, CancelNotice[]>;
}

/** A cancel answer that tells the backend the person declined; decided per dialog in the UI Bindings, never by the device model. */
export interface CancelNotice extends CommandUse {
  notice: string;
}

/** Splits an expression at top-level occurrences of `op` (`&&` or `||`), ignoring parentheses, brackets and quotes. */
function splitTop(expr: string, op: "&&" | "||"): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (depth === 0 && expr.startsWith(op, i)) {
      parts.push(expr.slice(start, i).trim());
      start = i + op.length;
      i++;
    }
  }
  parts.push(expr.slice(start).trim());
  return parts;
}

/** Strips parentheses that enclose the whole expression. */
function unwrap(expr: string): string {
  let e = expr.trim();
  for (;;) {
    if (!e.startsWith("(") || !e.endsWith(")")) return e;
    let depth = 0;
    for (let i = 0; i < e.length; i++) {
      if (e[i] === "(") depth++;
      else if (e[i] === ")") depth--;
      if (depth === 0 && i < e.length - 1) return e;
    }
    e = e.slice(1, -1).trim();
  }
}

const STATE_EQ = /^device\.state\s*===?\s*(['"])([a-z0-9-]+)\1$|^(['"])([a-z0-9-]+)\3\s*===?\s*device\.state$/;
const STATE_IN = /^\[([^\]]*)\]\.includes\(\s*device\.state\s*\)$/;

/**
 * The device states a gate allows, or null when the gate does not restrict the device state.
 * Only positive tests count (`device.state == 'a'`, `['a','b'].includes(device.state)`); `&&` intersects,
 * `||` unites, and any other term (a negation, `!=`, a flag such as `device.isRunning`) restricts nothing.
 */
export function gateStates(gate: string): Set<string> | null {
  const e = unwrap(gate);
  const disjuncts = splitTop(e, "||");
  if (disjuncts.length > 1) {
    const all = new Set<string>();
    for (const d of disjuncts) {
      const st = gateStates(d);
      if (!st) return null;
      for (const x of st) all.add(x);
    }
    return all;
  }
  const conjuncts = splitTop(e, "&&");
  if (conjuncts.length > 1) {
    const tests = conjuncts.map(gateStates).filter((st): st is Set<string> => st !== null);
    if (tests.length === 0) return null;
    return new Set([...tests[0]].filter((x) => tests.every((st) => st.has(x))));
  }
  const eq = STATE_EQ.exec(e);
  if (eq) return new Set([eq[2] ?? eq[4]]);
  const inn = STATE_IN.exec(e);
  if (inn) return new Set([...inn[1].matchAll(/(['"])([a-z0-9-]+)\1/g)].map((m) => m[2]));
  return null;
}

/** True when the gate cannot be true unless `term` holds: `term` is a conjunct on every `||` branch. */
export function gateRequires(gate: string, term: RegExp): boolean {
  const e = unwrap(gate);
  const disjuncts = splitTop(e, "||");
  if (disjuncts.length > 1) return disjuncts.every((d) => gateRequires(d, term));
  const conjuncts = splitTop(e, "&&");
  if (conjuncts.length > 1) return conjuncts.some((c) => gateRequires(c, term));
  return term.test(e);
}

/** Every `call: <operationId>` below a value, with where it is. */
function callsIn(v: unknown, at: string, out: [string, string][]): void {
  if (Array.isArray(v)) for (const [i, x] of v.entries()) callsIn(x, `${at}[${i}]`, out);
  else if (isObj(v))
    for (const [k, x] of Object.entries(v)) {
      if (k === "call" && typeof x === "string") out.push([`${at}.call`, x]);
      else callsIn(x, `${at}.${k}`, out);
    }
}

const NOT_STALE = /^!\s*device\.stale$/;
const READY = /^state\s*===?\s*(['"])ready\1$/;

const PLACEHOLDER = /<[^<>\n]+>|^UNKNOWN$/;

/** Every string (and map key) in the model that still holds a template placeholder or UNKNOWN. */
function placeholders(v: unknown, at: string, out: string[]): void {
  if (typeof v === "string") {
    if (PLACEHOLDER.test(v.trim())) out.push(`${at}: "${v}"`);
  } else if (Array.isArray(v)) for (const [i, x] of v.entries()) placeholders(x, `${at}[${i}]`, out);
  else if (isObj(v))
    for (const [k, x] of Object.entries(v)) {
      if (PLACEHOLDER.test(k)) out.push(`${at ? `${at}.` : ""}${k}`);
      placeholders(x, at ? `${at}.${k}` : k, out);
    }
}

function readModel(raw: unknown, err: (where: string, message: string) => void, warn: (where: string, message: string) => void): DeviceModel | null {
  if (!isObj(raw)) {
    err("device-model", "the file must be a YAML map");
    return null;
  }
  const left: string[] = [];
  placeholders(raw, "", left);
  for (const p of left) err(p.split(":")[0] || "device-model", `not filled in yet (template placeholder or UNKNOWN): ${p}`);
  const model: DeviceModel = {
    device: typeof raw.device === "string" ? raw.device : "",
    apiSpecs: strings(raw.apiSpecs),
    states: [],
    stateSource: null,
    commands: new Map(),
    safety: new Map(),
    errors: new Map(),
  };
  if (!model.device) err("device", "name the device (`device: <id>`)");

  // States and where the GUI reads them.
  const state = isObj(raw.state) ? raw.state : null;
  if (!state) err("state", "declare `state:` with `values:` and `source:`");
  else {
    model.states = strings(state.values);
    if (model.states.length === 0) err("state.values", "declare at least one device state");
    for (const s of model.states) if (!STATE.test(s)) err("state.values", `state "${s}" must be kebab-case`);
    for (const d of new Set(model.states.filter((x, i) => model.states.indexOf(x) !== i))) err("state.values", `duplicate state "${d}"`);
    if (!isObj(state.source) || typeof state.source.call !== "string") err("state.source", "name the operation the GUI reads the state from (`source: { call: <operationId>, path: $.<field> }`)");
    else {
      const src = state.source;
      model.stateSource = { call: src.call as string, path: typeof src.path === "string" ? src.path : undefined, poll: typeof src.poll === "string" ? src.poll : undefined };
      if (src.path !== undefined && (typeof src.path !== "string" || !JSON_PATH.test(src.path))) err("state.source.path", "path is like `$.state`");
      if (src.poll !== undefined && (typeof src.poll !== "string" || !DURATION.test(src.poll))) err("state.source.poll", "poll is like `1s` or `500ms`");
    }
    if (state.staleAfter !== undefined && (typeof state.staleAfter !== "string" || !DURATION.test(state.staleAfter))) err("state.staleAfter", "staleAfter is like `3s`");
  }
  const states = new Set(model.states);

  // Safety rules first: commands refer to them.
  const safety = raw.safety === undefined ? {} : raw.safety;
  if (!isObj(safety)) err("safety", "must map rule ids (SAF-001) to rules");
  else
    for (const [id, rule] of Object.entries(safety)) {
      const at = `safety.${id}`;
      if (!SAFETY_ID.test(id)) err(at, "rule id is like SAF-001");
      if (!isObj(rule)) {
        err(at, "must be a map with kind and statement");
        continue;
      }
      const kind = typeof rule.kind === "string" ? rule.kind : "";
      if (!(SAFETY_KINDS as readonly string[]).includes(kind)) err(`${at}.kind`, `kind must be one of ${SAFETY_KINDS.join(", ")}`);
      const statement = typeof rule.statement === "string" ? rule.statement.trim() : "";
      if (!statement) err(`${at}.statement`, "state the rule in one sentence");
      model.safety.set(id, { kind, statement, requirements: strings(rule.requirements) });
    }

  // Commands.
  if (!isObj(raw.commands) || Object.keys(raw.commands).length === 0) err("commands", "declare the device commands, one per operationId");
  else
    for (const [op, c] of Object.entries(raw.commands)) {
      const at = `commands.${op}`;
      if (!OPERATION.test(op)) err(at, "the key is the command's operationId");
      if (!isObj(c)) {
        err(at, "must be a map");
        continue;
      }
      let allowedIn: string[] | "any" = "any";
      if (c.allowedIn === "any") allowedIn = "any";
      else if (Array.isArray(c.allowedIn)) {
        allowedIn = strings(c.allowedIn);
        if (allowedIn.length === 0) err(`${at}.allowedIn`, "name at least one state, or `any`");
        for (const s of allowedIn) if (!states.has(s)) err(`${at}.allowedIn`, `"${s}" is not a device state`);
      } else err(`${at}.allowedIn`, "list the device states the command is allowed in, or `any`");
      const confirm = c.confirm === undefined ? "none" : c.confirm;
      if (typeof confirm !== "string" || !CONFIRM.has(confirm)) err(`${at}.confirm`, "confirm is `required` or `none`");
      const priority = c.priority === undefined ? "normal" : c.priority;
      if (typeof priority !== "string" || !PRIORITY.has(priority)) err(`${at}.priority`, "priority is `normal` or `emergency`");
      if (priority === "emergency" && allowedIn !== "any") err(`${at}.allowedIn`, "an emergency command is allowed in every state (`any`)");
      if (priority === "emergency" && confirm === "required") err(`${at}.confirm`, "an emergency command is never behind a confirmation");
      const ruleIds = strings(c.safety);
      for (const r of ruleIds) if (!model.safety.has(r)) err(`${at}.safety`, `${r} is not a rule under safety`);
      if (c.ui !== undefined && c.ui !== "none") err(`${at}.ui`, "ui is only `none` (the command has no screen element; say why in a comment)");
      if (priority === "emergency" && c.ui === "none") err(`${at}.ui`, "an emergency command always has a screen element");
      if (isObj(c.expect)) {
        for (const s of strings(c.expect.state)) if (!states.has(s)) err(`${at}.expect.state`, `"${s}" is not a device state`);
        if (c.expect.within !== undefined && (typeof c.expect.within !== "string" || !DURATION.test(c.expect.within))) err(`${at}.expect.within`, "within is like `10s`");
      }
      model.commands.set(op, {
        operationId: op,
        allowedIn,
        confirm: confirm === "required" ? "required" : "none",
        priority: priority === "emergency" ? "emergency" : "normal",
        safety: ruleIds,
        requirements: strings(c.requirements),
        ui: c.ui === "none" ? "none" : undefined,
      });
    }

  // Device transitions (documentation the tests are written from; only their ends are checked).
  for (const [i, t] of (Array.isArray(raw.transitions) ? raw.transitions : []).entries()) {
    const at = `transitions[${i}]`;
    if (!isObj(t)) {
      err(at, "must be a map with from, to and by");
      continue;
    }
    for (const end of ["from", "to"] as const) {
      const v = t[end];
      const list = v === "*" ? [] : typeof v === "string" ? [v] : strings(v);
      for (const s of list) if (!states.has(s)) err(`${at}.${end}`, `"${s}" is not a device state`);
    }
    if (typeof t.by !== "string") err(`${at}.by`, "by is an operationId or `event:<name>`");
    else if (!t.by.startsWith("event:") && !model.commands.has(t.by)) err(`${at}.by`, `"${t.by}" is not a command (write device-side changes as event:<name>)`);
  }

  // Error table.
  if (raw.errors !== undefined) {
    if (!isObj(raw.errors)) err("errors", "must map error kinds to { http, message }");
    else
      for (const [kind, e] of Object.entries(raw.errors)) {
        const at = `errors.${kind}`;
        if (kind !== "default" && !STATE.test(kind)) err(at, "error kind is kebab-case or `default`");
        if (!isObj(e)) {
          err(at, "must be a map");
          continue;
        }
        const http = (Array.isArray(e.http) ? e.http : []).map(String);
        for (const code of http) if (!/^[1-5]\d\d$/.test(code)) err(`${at}.http`, `"${code}" is not an HTTP status`);
        if (kind !== "default" && http.length === 0) warn(at, "no HTTP status maps to this kind");
        if (typeof e.message !== "string" || !e.message.trim()) warn(`${at}.message`, "no message text: the screen will have none to copy verbatim");
        model.errors.set(kind, { http, codes: (Array.isArray(e.codes) ? e.codes : []).map(String), message: typeof e.message === "string" ? e.message : undefined });
      }
  }
  if (isObj(raw.timing))
    for (const [k, v] of Object.entries(raw.timing)) if (typeof v !== "string" || !DURATION.test(v)) err(`timing.${k}`, "a duration is like `5s`, `500ms` or `2min`");

  // Every rule is enforced by a command, or stands on its own (stale data, permission) and is tested directly.
  const referenced = new Set([...model.commands.values()].flatMap((c) => c.safety));
  for (const [id, rule] of model.safety) {
    if (!referenced.has(id) && !["stale", "permission", "other", "limit"].includes(rule.kind)) warn(`safety.${id}`, `a ${rule.kind} rule that no command names`);
  }
  if (![...model.commands.values()].some((c) => c.priority === "emergency")) warn("commands", "no command has `priority: emergency`; say in a comment why the device has no emergency stop from the GUI");
  return model;
}

/** `/api/v1/runs/{id}` as a pattern for request paths, with or without a server prefix. */
export function pathPattern(path: string): RegExp {
  const body = path
    .split(/(\{[^}]+\})/)
    .map((part) => (/^\{[^}]+\}$/.test(part) ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  return new RegExp(`(^|/)${body.replace(/^\//, "")}$`);
}

function caseText(c: NonNullable<CasesFile["cases"]>[number]): string {
  const parts = [strings(c.requirements).join(" "), typeof c.notes === "string" ? c.notes : "", typeof c.title === "string" ? c.title : "", strings(c.conditions).join(" ")];
  return parts.join(" ");
}

export function checkDevice(input: DeviceCheckInput): DeviceCheckOutput {
  const findings: Finding[] = [];
  const checked: string[] = [];
  const notChecked: string[] = [];
  const err = (where: string, message: string) => findings.push({ level: "error", where, message });
  const warn = (where: string, message: string) => findings.push({ level: "warning", where, message });
  const operations = new Map<string, Operation>();
  const uses = new Map<string, CommandUse[]>();
  const safetyCases = new Map<string, string[]>();
  const commandCases = new Map<string, string[]>();
  const cancelNotices = new Map<string, CancelNotice[]>();
  const done = (model: DeviceModel | null): DeviceCheckOutput => {
    const errors = findings.filter((f) => f.level === "error");
    return {
      result: { pass: errors.length === 0, findings_count: errors.length, findings: errors, warnings: findings.filter((f) => f.level === "warning"), checked, not_checked: notChecked },
      model,
      operations,
      uses,
      safetyCases,
      commandCases,
      cancelNotices,
    };
  };

  // Level 1.
  const model = readModel(input.model, err, warn);
  if (!model) return done(null);
  checked.push("model");
  // Operations some cancel answer calls: whether the backend is told of a cancel is decided per dialog, when the design's
  // interaction is bound to the API, so they come from the UI Bindings and are no commands of the model.
  const notices = new Set<string>();
  for (const table of input.bindings)
    for (const s of isObj(table.raw) && isObj(table.raw.screens) ? Object.values(table.raw.screens) : [])
      for (const el of isObj(s) && isObj(s.elements) ? Object.values(s.elements) : [])
        if (isObj(el) && isObj(el.on) && isObj(el.on.press) && el.on.press.cancels !== undefined && typeof el.on.press.call === "string" && !model.commands.has(el.on.press.call))
          notices.add(el.on.press.call);

  // Level 2.
  for (const spec of model.apiSpecs) {
    const file = isAbsolute(spec) ? spec : join(input.projectDir, spec);
    if (!existsSync(file)) {
      err("apiSpecs", `${spec} not found`);
      continue;
    }
    try {
      const text = readFileSync(file, "utf-8");
      const doc = file.endsWith(".json") ? JSON.parse(text) : parseYaml(text);
      for (const op of operationsOf(doc, spec)) {
        // Two documents with one operationId: the later would silently replace the earlier.
        const first = operations.get(op.operationId);
        if (first) err(`apiSpecs: ${spec}`, `duplicate operationId "${op.operationId}" (also in ${first.source})`);
        else operations.set(op.operationId, op);
      }
      for (const m of reviewMarks(doc, spec)) err(`apiSpecs: ${spec}: ${m.where}`, `the contract is still a draft here (x-review): ${m.question}`);
    } catch (e) {
      err("apiSpecs", `${spec} does not parse: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (operations.size === 0) notChecked.push(model.apiSpecs.length ? "contract (the apiSpecs have no operations)" : "contract (no apiSpecs in the model)");
  else {
    checked.push("contract");
    for (const op of model.commands.keys()) {
      const o = operations.get(op);
      if (!o) err(`commands.${op}`, `operationId "${op}" is not in the contract`);
      else if (o.method === "GET") warn(`commands.${op}`, `${op} is a GET; a command changes the device`);
    }
    if (model.stateSource) {
      const o = operations.get(model.stateSource.call);
      if (!o) err("state.source", `operationId "${model.stateSource.call}" is not in the contract`);
      else if (model.stateSource.path && schemaHasPath(o.doc, o.responseSchema, model.stateSource.path) === false) {
        err("state.source.path", `${model.stateSource.path} is not in the ${o.operationId} response`);
      }
    }
    const declared = new Set([...operations.values()].flatMap((o) => o.responseCodes));
    for (const [kind, e] of model.errors) for (const code of e.http) if (!declared.has(code)) warn(`errors.${kind}`, `no operation declares a ${code} response`);
    for (const o of operations.values()) {
      if (o.method !== "GET" && !o.shared && !model.commands.has(o.operationId) && !notices.has(o.operationId)) warn(o.source, `${o.method} ${o.path} (${o.operationId}) changes the device but is not a command of the model`);
    }
  }

  // Level 3.
  if (input.bindings.length === 0) notChecked.push("UI Bindings (no table given)");
  else {
    checked.push("UI Bindings");
    let stateShown = false;
    for (const table of input.bindings) {
      if (!isObj(table.raw) || !isObj(table.raw.screens)) {
        err(table.file, "no `screens:` map in the UI Bindings table");
        continue;
      }
      for (const m of reviewMarks(table.raw, table.file)) err(`${table.file}: ${m.where}`, `the UI Bindings are still a draft here (x-review): ${m.question}`);
      for (const [screenId, s] of Object.entries(table.raw.screens)) {
        if (!isObj(s)) continue;
        const elements = isObj(s.elements) ? s.elements : {};
        const ids = new Set([...Object.keys(elements), ...strings(s.static)]);
        const actionsOf = (el: Obj) => (isObj(el.on) ? Object.entries(el.on).filter((e): e is [string, Obj] => isObj(e[1])) : []);
        const stray: [string, string][] = [];
        for (const [k, v] of Object.entries(s)) if (k !== "elements") callsIn(v, `screens.${screenId}.${k}`, stray);
        for (const [elId, el] of Object.entries(elements))
          if (isObj(el)) for (const [k, v] of Object.entries(el)) if (k !== "on") callsIn(v, `screens.${screenId}.elements.${elId}.${k}`, stray);
        for (const [where, call] of stray)
          if (model.commands.has(call)) err(`${table.file}: ${where}`, `${call} is a device command; it is sent only when the person presses an element, never on entering a screen or from a data source`);
        // A confirmation is answered by pressing. The cancel answer never moves the device: it sends nothing, or a notice
        // that tells the backend the person declined, as this dialog's binding decides.
        const guardedCommand = (target: unknown) => {
          const el = typeof target === "string" ? elements[target] : undefined;
          const press = isObj(el) && isObj(el.on) && isObj(el.on.press) ? el.on.press : undefined;
          return press && typeof press.call === "string" ? model.commands.get(press.call) : undefined;
        };
        for (const [elId, el] of Object.entries(elements)) {
          if (!isObj(el)) continue;
          for (const [event, act] of actionsOf(el)) {
            const at = `${table.file}: screens.${screenId}.elements.${elId}.on.${event}`;
            for (const key of ["confirms", "cancels"] as const)
              if (act[key] !== undefined && event !== "press") err(at, `${key}: ${String(act[key])} answers a confirmation, which is answered by pressing (on.press), not on ${event}`);
            if (act.cancels === undefined || act.call === undefined) continue;
            const cmd = guardedCommand(act.cancels);
            if (cmd && act.call === cmd.operationId) err(`${at}.call`, `the cancel answer of ${String(act.cancels)} sends ${cmd.operationId} itself: cancelling would do what the person declined`);
            else if (typeof act.call === "string" && model.commands.has(act.call))
              err(`${at}.call`, `the cancel answer of ${String(act.cancels)} sends the device command ${act.call}: a cancel must not move the device (call a notice operation, or nothing)`);
            else if (typeof act.call === "string") {
              const key = cmd?.operationId ?? String(act.cancels);
              cancelNotices.set(key, [...(cancelNotices.get(key) ?? []), { table: table.file, screen: screenId, element: elId, event, notice: act.call }]);
            }
          }
        }
        for (const [elId, el] of Object.entries(elements)) {
          if (!isObj(el)) continue;
          const at = `${table.file}: screens.${screenId}.elements.${elId}`;
          if (isObj(el.source) && model.stateSource && el.source.call === model.stateSource.call) stateShown = true;
          for (const [event, a] of actionsOf(el)) {
            if (typeof a.call !== "string") continue;
            const cmd = model.commands.get(a.call);
            if (!cmd) {
              const o = operations.get(a.call);
              if (o && o.method !== "GET" && !o.shared && !notices.has(a.call)) warn(at, `calls ${a.call}, which changes the device but is not a command of the model`);
              continue;
            }
            const list = uses.get(cmd.operationId) ?? [];
            list.push({ table: table.file, screen: screenId, element: elId, event });
            uses.set(cmd.operationId, list);
            if (event !== "press") err(`${at}.on.${event}`, `${cmd.operationId} is a device command; it is sent only when the person presses an element (on.press)`);
            const gate = typeof el.enabledWhen === "string" ? el.enabledWhen.trim() : "";
            if (cmd.priority === "emergency") {
              if (el.enabledWhen !== undefined) err(`${at}.enabledWhen`, `${cmd.operationId} is the emergency command; its element is never disabled (remove enabledWhen)`);
              if (el.visibleWhen !== undefined) err(`${at}.visibleWhen`, `${cmd.operationId} is the emergency command; its element is always shown (remove visibleWhen)`);
              if (a.transition !== undefined) err(`${at}.on.${event}.transition`, `${cmd.operationId} is the emergency command; it does not wait in a screen state (remove transition)`);
              if (a.confirm !== undefined) err(`${at}.on.${event}.confirm`, `${cmd.operationId} is the emergency command; it is never behind a confirmation`);
              continue;
            }
            if (cmd.allowedIn !== "any") {
              const allowed = cmd.allowedIn;
              const st = gate ? gateStates(gate) : null;
              if (!gate) err(`${at}.enabledWhen`, `${cmd.operationId} is allowed only in ${allowed.join(", ")}; gate the element with enabledWhen on device.state`);
              else if (!st) err(`${at}.enabledWhen`, `${cmd.operationId} is allowed only in ${allowed.join(", ")}; enabledWhen must test device.state positively (device.state == 'a' or ['a','b'].includes(device.state)) on every branch`);
              else {
                for (const x of st) if (!allowed.includes(x)) err(`${at}.enabledWhen`, `enabledWhen lets ${cmd.operationId} be sent in '${x}', which is not in its allowedIn (${allowed.join(", ")})`);
                for (const x of allowed) if (!st.has(x)) warn(`${at}.enabledWhen`, `enabledWhen does not allow '${x}', although ${cmd.operationId} is allowed there`);
              }
            }
            const rules = (kind: string) => [...model.safety].filter(([, r]) => r.kind === kind).map(([id]) => id);
            const stale = rules("stale");
            if (stale.length && !gateRequires(gate, NOT_STALE)) err(`${at}.enabledWhen`, `${stale.join(", ")}: ${cmd.operationId} must not be sent while the device state is stale; add \`!device.stale &&\` to enabledWhen`);
            const lockout = rules("lockout").filter((id) => cmd.safety.includes(id));
            if (lockout.length) {
              if (!gateRequires(gate, READY)) err(`${at}.enabledWhen`, `${lockout.join(", ")}: ${cmd.operationId} must not be sent while another command is in flight; add \`state == 'ready'\` to enabledWhen`);
              if (a.transition !== "sending") err(`${at}.on.${event}.transition`, `${lockout.join(", ")}: ${cmd.operationId} must move the screen to sending while it waits (transition: sending)`);
            }
            if (cmd.confirm === "required") {
              const c = a.confirm;
              if (!isObj(c) || typeof c.dialog !== "string") err(`${at}.on.${event}`, `${cmd.operationId} needs a confirmation: add confirm: { dialog: <ui-id>, message: "<verbatim text>" }`);
              else {
                if (!ids.has(c.dialog)) err(`${at}.on.${event}.confirm.dialog`, `"${c.dialog}" is not an element of screen ${screenId}`);
                if (typeof c.message !== "string" || !c.message.trim()) warn(`${at}.on.${event}.confirm.message`, "no confirmation text to copy verbatim");
                const answers = Object.values(elements).filter(isObj).flatMap((other) => actionsOf(other).filter(([ev]) => ev === "press").map(([, act]) => act));
                if (!answers.some((act) => act.confirms === elId)) err(`${at}.on.${event}.confirm`, `no element of screen ${screenId} has on.press.confirms: ${elId}`);
                if (!answers.some((act) => act.cancels === elId)) err(`${at}.on.${event}.confirm`, `no element of screen ${screenId} has on.press.cancels: ${elId}`);
              }
            }
          }
        }
      }
    }
    for (const cmd of model.commands.values()) {
      if (!uses.has(cmd.operationId) && cmd.priority === "emergency") err(`commands.${cmd.operationId}`, "no screen element sends the emergency command");
      else if (!uses.has(cmd.operationId) && cmd.ui !== "none") err(`commands.${cmd.operationId}`, "no screen element calls it; bind it, or mark it `ui: none` and say why");
    }
    if (model.stateSource && !stateShown) warn("state.source", `no element shows the device state (source.call: ${model.stateSource.call})`);
  }

  // Level 4.
  if (!input.cases) notChecked.push("acceptance cases (no angular-acceptance-cases.json given)");
  else {
    checked.push("acceptance cases");
    const cases = Array.isArray(input.cases.cases) ? input.cases.cases : [];
    for (const id of model.safety.keys()) {
      const re = new RegExp(`(^|[^A-Za-z0-9-])${id.replace(/[-]/g, "\\-")}(?![A-Za-z0-9-])`);
      const hits = cases.filter((c) => re.test(caseText(c))).map((c) => String(c.id));
      safetyCases.set(id, hits);
      if (hits.length === 0) err(`safety.${id}`, `no acceptance case verifies ${id} (name it in the case's requirement ids)`);
    }
    const where = (o: Operation) => (o.basePath ? `${o.basePath}${o.path}` : o.path);
    const paramCount = (p: string) => (p.match(/\{[^}]+\}/g) ?? []).length;
    const opFor = (r: Obj) => {
      if (typeof r.method !== "string" || typeof r.path !== "string") return undefined;
      const method = r.method.toUpperCase();
      const matches = [...operations.values()].filter((o) => method === o.method && requestMatches(o, r.path as string));
      if (matches.length <= 1) return matches[0];
      matches.sort((a, b) => paramCount(a.path) - paramCount(b.path) || b.path.length - a.path.length);
      return matches[0];
    };
    for (const cmd of model.commands.values()) {
      const o = operations.get(cmd.operationId);
      if (!o) continue;
      const hits = cases
        .filter((c) => (Array.isArray(c.expectedApi) ? c.expectedApi : []).some((r) => isObj(r) && opFor(r) === o))
        .map((c) => String(c.id));
      commandCases.set(cmd.operationId, hits);
      if (hits.length === 0) warn(`commands.${cmd.operationId}`, `no acceptance case expects the request ${o.method} ${where(o)}`);
    }
    for (const [command, list] of cancelNotices)
      for (const u of list) {
        const n = operations.get(u.notice);
        if (n && !cases.some((c) => (Array.isArray(c.expectedApi) ? c.expectedApi : []).some((r) => isObj(r) && opFor(r) === n)))
          warn(`${u.table}: screens.${u.screen}.elements.${u.element}.on.${u.event}.call`, `no acceptance case expects the cancel notice ${n.method} ${where(n)} (and that ${command} is not sent)`);
      }
    // The requests and responses of the cases speak the contract: a test-first E2E built on a typo fails for the wrong reason.
    if (operations.size)
      for (const c of cases) {
        const at = `cases.${String(c.id)}`;
        for (const r of Array.isArray(c.expectedApi) ? c.expectedApi : []) {
          if (!isObj(r) || typeof r.path !== "string") continue;
          const o = opFor(r);
          if (!o) {
            warn(`${at}.expectedApi`, `${String(r.method)} ${r.path} is no operation of the contract (check the path, including the server base path)`);
            continue;
          }
          if (!isObj(r.body)) continue;
          const props = propertiesOf(o.doc, o.requestSchema);
          if (!o.requestSchema) err(`${at}.expectedApi`, `${o.operationId} has no JSON request body, but the case expects one`);
          else if (props.size) for (const k of Object.keys(r.body)) if (!props.has(k)) err(`${at}.expectedApi`, `"${k}" is not a property of the ${o.operationId} request body`);
        }
        for (const m of Array.isArray(c.mockApi) ? c.mockApi : []) {
          if (!isObj(m) || typeof m.path !== "string") continue;
          const o = opFor(m);
          if (!o) {
            warn(`${at}.mockApi`, `${String(m.method)} ${m.path} is no operation of the contract (check the path, including the server base path)`);
            continue;
          }
          const status = String(m.status);
          if (typeof m.status === "number" && !o.responseCodes.includes(status) && !o.responseCodes.includes("default") && !o.responseCodes.includes(`${status[0]}XX`))
            warn(`${at}.mockApi`, `${o.operationId} declares no ${status} response (declared: ${o.responseCodes.join(", ") || "none"})`);
        }
      }
  }
  return done(model);
}

/** Safety rule x command x screen element x acceptance case, for review. */
export function renderDeviceMatrix(out: DeviceCheckOutput): string {
  const model = out.model;
  if (!model) return "";
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const notes = (op: string) => {
    const ns = [...new Set((out.cancelNotices.get(op) ?? []).map((u) => `\`${u.notice}\``))];
    return ns.length ? ` (cancel: ${ns.join(", ")})` : "";
  };
  const lines = [`# Device safety matrix: ${model.device}`, "", "| Rule | Kind | Statement | Commands | Screen elements | Acceptance cases |", "| --- | --- | --- | --- | --- | --- |"];
  for (const [id, rule] of model.safety) {
    const cmds = [...model.commands.values()].filter((c) => c.safety.includes(id));
    const els = cmds.flatMap((c) => (out.uses.get(c.operationId) ?? []).map((u) => `\`${u.element}\``));
    const cases = out.safetyCases.get(id);
    lines.push(
      `| ${id} | ${rule.kind} | ${cell(rule.statement)} | ${cmds.map((c) => `\`${c.operationId}\``).join(", ") || "-"} | ${[...new Set(els)].join(", ") || "-"} | ${cases ? cases.join(", ") || "**none**" : "not checked"} |`,
    );
  }
  lines.push("", "| Command | Allowed in | Confirm | Priority | Screen elements | Cases asserting the request |", "| --- | --- | --- | --- | --- | --- |");
  for (const c of model.commands.values()) {
    const els = (out.uses.get(c.operationId) ?? []).map((u) => `\`${u.element}\` (${u.screen})`);
    const cases = out.commandCases.get(c.operationId);
    lines.push(
      `| \`${c.operationId}\` | ${c.allowedIn === "any" ? "any" : c.allowedIn.join(", ")} | ${c.confirm}${notes(c.operationId)} | ${c.priority} | ${els.join(", ") || (c.ui === "none" ? "none (ui: none)" : "-")} | ${cases ? cases.join(", ") || "-" : "not checked"} |`,
    );
  }
  return lines.join("\n");
}
