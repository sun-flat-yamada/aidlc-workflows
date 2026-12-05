// angular-binding-tests-lib.ts — test perspectives from the screen-to-API binding table (angular plugin).
//
// Every row of a UI Bindings table is a promise the screen makes: pressing this
// element sends that request, this element is disabled in these device states,
// the cancel button of this dialog sends nothing, and so on. This library turns
// each promise into a test perspective with a stable id (`BT-<ui-id>-<aspect>`),
// marks the ones a safety rule of the device model stands behind, and checks
// which of them the acceptance cases and the unit / E2E specs already cover:
//   - an acceptance case covers a perspective when it names the element (its
//     `@ui-id` references) and its expectations match (the request is expected,
//     or "<METHOD> <path> は送信されない" / "@<ui-id> が無効"; the device state of
//     its status mock; the stale banner; the cancel button; ...),
//   - a spec covers a perspective when its text carries the perspective id
//     (put the id in the `it(...)` title).
// The ids depend only on the table and the device model, so a spec keeps its
// perspective across regenerations, and a spec naming an id that no longer
// exists shows a binding that changed under it.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { Finding, Operation } from "./angular-bindings-lib.ts";
import { type DeviceModel, gateRequires, pathPattern } from "./angular-device-lib.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

// Error kinds the SDK mapped to HTTP codes, used when the device model has no error table.
const ERROR_CODES: Record<string, string[]> = { validation: ["400", "422"], busy: ["409", "503"], "not-found": ["404"] };
const NOT_STALE = /^!\s*device\.stale$/;
const READY = /^state\s*===?\s*(['"])ready\1$/;

export interface Request {
  operationId: string;
  method: string;
  path: string;
}

export type Expect = "sends" | "not-sent" | "shows";

export interface Perspective {
  id: string;
  screen: string;
  element: string;
  /** What the test checks, in plain words. */
  statement: string;
  /** component: a component (Karma) test can check it; e2e: it needs the running screen; both. */
  level: "component" | "e2e" | "both";
  /** What the perspective protects: SAF-* rules of the device model, and `allowedIn` for the device states a command is refused in. */
  safety: string[];
  expect: Expect;
  request?: Request;
  when: {
    state?: string;
    field?: string;
    stale?: boolean;
    sending?: boolean;
    ok?: string;
    cancel?: string;
    errorKind?: string;
    codes?: string[];
    /** The `code` values of the error body that tell this kind apart from others with the same status. */
    bodyCodes?: string[];
  };
  cases: string[];
  specs: string[];
}

export interface CaseLike {
  id?: unknown;
  uiRefs?: unknown;
  expectedApi?: unknown;
  expectedUi?: unknown;
  notes?: unknown;
  mockApi?: unknown;
}

export interface GenerateInput {
  tables: { file: string; raw: unknown }[];
  model: DeviceModel | null;
  operations: Map<string, Operation>;
}

const req = (operations: Map<string, Operation>, call: string): Request | undefined => {
  const op = operations.get(call);
  return op ? { operationId: call, method: op.method, path: op.path } : undefined;
};
const reqText = (r: Request | undefined, call: string) => (r ? `${r.method} ${r.path}` : call);

/** The perspectives a set of binding tables promises, in table order. */
export function generatePerspectives(input: GenerateInput): Perspective[] {
  const { model, operations } = input;
  const out: Perspective[] = [];
  const rulesOf = (ids: string[], kind: string) => ids.filter((id) => model?.safety.get(id)?.kind === kind);
  const staleRules = model ? [...model.safety].filter(([, r]) => r.kind === "stale").map(([id]) => id) : [];
  const add = (p: Omit<Perspective, "cases" | "specs">) => {
    if (!out.some((x) => x.id === p.id)) out.push({ ...p, cases: [], specs: [] });
  };
  for (const table of input.tables) {
    if (!isObj(table.raw) || !isObj(table.raw.screens)) continue;
    for (const [screen, s] of Object.entries(table.raw.screens)) {
      if (!isObj(s) || screen.startsWith("x-")) continue;
      const elements = Object.entries(isObj(s.elements) ? s.elements : {}).filter((e): e is [string, Obj] => isObj(e[1]) && !e[0].startsWith("x-"));
      const answer = (key: "confirms" | "cancels", target: string) =>
        elements.find(([, el]) => isObj(el.on) && Object.values(el.on).some((a) => isObj(a) && a[key] === target))?.[0];
      for (const [elId, el] of elements) {
        const base = { screen, element: elId };
        if (isObj(el.source) && typeof el.source.call === "string") {
          const path = typeof el.source.path === "string" ? el.source.path : "$";
          const poll = typeof el.source.poll === "string" ? `（${el.source.poll} ごと）` : "";
          const map = isObj(el.map) ? `、値ごとの見た目（map の ${Object.keys(el.map).length} 通り）` : "";
          add({ ...base, id: `BT-${elId}-shows`, statement: `${reqText(req(operations, el.source.call), el.source.call)} の応答の ${path} を ${elId} に表示する${poll}${map}`, level: "component", safety: [], expect: "shows", request: req(operations, el.source.call), when: {} });
        }
        if (typeof el.visibleWhen === "string") {
          const stale = /device\.stale/.test(el.visibleWhen) ? staleRules : [];
          add({ ...base, id: `BT-${elId}-visible`, statement: `${el.visibleWhen} のときだけ ${elId} を出す`, level: "component", safety: stale, expect: "shows", when: stale.length ? { stale: true } : {} });
        }
        if (typeof el.validate === "string") {
          const field = typeof el.bind === "string" ? el.bind.split(".").pop() : undefined;
          // The command whose request maps this field.
          const sender = elements.flatMap(([, other]) => (isObj(other.on) ? Object.values(other.on) : [])).find((a) => isObj(a) && isObj(a.request) && field !== undefined && Object.values(a.request).some((v) => typeof v === "string" && v.split(".").pop() === field)) as Obj | undefined;
          const call = typeof sender?.call === "string" ? sender.call : undefined;
          const cmd = call ? model?.commands.get(call) : undefined;
          add({
            ...base,
            id: `BT-${elId}-invalid`,
            statement: `${elId} の値が ${el.validate} を満たさないとき、${call ? `${reqText(req(operations, call), call)} を送らず` : "送らず"}エラーを出す`,
            level: "both",
            safety: cmd ? rulesOf(cmd.safety, "limit") : [],
            expect: "not-sent",
            request: call ? req(operations, call) : undefined,
            when: {},
          });
        }
        for (const [event, a] of Object.entries(isObj(el.on) ? el.on : {})) {
          if (!isObj(a) || typeof a.call !== "string") continue;
          const call = a.call;
          const r = req(operations, call);
          const rt = reqText(r, call);
          const ev = event === "press" ? "" : `${event}-`;
          const verb = event === "press" ? "押す" : event;
          const cmd = model?.commands.get(call);
          const safety = cmd?.safety ?? [];
          const gate = typeof el.enabledWhen === "string" ? el.enabledWhen : "";
          const confirm = isObj(a.confirm) && typeof a.confirm.dialog === "string" ? a.confirm : null;
          const ok = confirm ? answer("confirms", elId) : undefined;
          const cancel = confirm ? answer("cancels", elId) : undefined;
          // Whether the cancel tells the backend is decided per dialog: the cancel answer's own call.
          const cancelPress = cancel ? elements.find(([id]) => id === cancel)?.[1].on : undefined;
          const notice = isObj(cancelPress) && isObj(cancelPress.press) && typeof cancelPress.press.call === "string" ? cancelPress.press.call : undefined;
          if (cmd?.priority === "emergency") {
            const em = rulesOf(safety, "emergency");
            add({ ...base, id: `BT-${elId}-${ev}sends`, statement: `${elId} を${verb}と確認なしで即座に ${rt} を送る`, level: "both", safety: em, expect: "sends", request: r, when: {} });
            add({ ...base, id: `BT-${elId}-always`, statement: `どの装置状態・画面状態（送信中を含む）でも ${elId} は押せる（無効にしない・隠さない）`, level: "component", safety: em, expect: "shows", when: {} });
            if (staleRules.length) add({ ...base, id: `BT-${elId}-stale`, statement: `通信が途絶えていても ${elId} は押せて ${rt} を送る`, level: "both", safety: em, expect: "sends", request: r, when: { stale: true } });
            continue;
          }
          add({
            ...base,
            id: `BT-${elId}-${ev}sends`,
            statement: `${elId} を${verb}${ok ? `、確認ダイアログ ${confirm?.dialog} の ${ok} を押す` : ""}と ${rt} を送る${isObj(a.request) ? `（本文: ${Object.keys(a.request).join(", ")}）` : ""}`,
            level: "both",
            safety,
            expect: "sends",
            request: r,
            when: ok ? { ok } : {},
          });
          if (confirm)
            add({ ...base, id: `BT-${elId}-confirm-cancel`, statement: `${elId} を${verb}と確認ダイアログ ${confirm.dialog} が出て、${cancel ?? "キャンセル"} では ${rt} を送らない${notice ? `（キャンセルの通知 ${reqText(req(operations, notice), notice)} だけを送る）` : ""}`, level: "both", safety: rulesOf(safety, "confirm"), expect: "not-sent", request: r, when: cancel ? { cancel } : {} });
          if (cmd && cmd.allowedIn !== "any" && model) {
            for (const st of model.states.filter((x) => !(cmd.allowedIn as string[]).includes(x)))
              add({ ...base, id: `BT-${elId}-not-in-${st}`, statement: `装置状態が ${st} のとき ${elId} は押せず、${rt} を送らない`, level: "component", safety: ["allowedIn"], expect: "not-sent", request: r, when: { state: st } });
          } else if (gate && !model)
            add({ ...base, id: `BT-${elId}-disabled`, statement: `enabledWhen（${gate}）が偽のとき ${elId} は押せず、${rt} を送らない`, level: "component", safety: [], expect: "not-sent", request: r, when: {} });
          const fields = [...new Set([...gate.matchAll(/device\.([A-Za-z_]\w*)/g)].map((m) => m[1]))].filter((f) => f !== "state" && f !== "stale" && gateRequires(gate, new RegExp(`^device\\.${f}$`)));
          for (const f of fields)
            add({ ...base, id: `BT-${elId}-needs-${f}`, statement: `device.${f} が偽のとき ${elId} は押せず、${rt} を送らない`, level: "component", safety: rulesOf(safety, "interlock"), expect: "not-sent", request: r, when: { field: f } });
          if (gate && gateRequires(gate, NOT_STALE))
            add({ ...base, id: `BT-${elId}-stale`, statement: `通信が途絶えている（device.stale）とき ${elId} は押せず、${rt} を送らない`, level: "both", safety: staleRules, expect: "not-sent", request: r, when: { stale: true } });
          if (gate && gateRequires(gate, READY) && a.transition === "sending")
            add({ ...base, id: `BT-${elId}-sending`, statement: `ほかのコマンドの応答を待つ間（画面の状態 sending）は ${elId} を押せず、${rt} を送らない`, level: "component", safety: rulesOf(safety, "lockout"), expect: "not-sent", request: r, when: { sending: true } });
          for (const [kind, o] of Object.entries(isObj(a.errors) ? a.errors : {})) {
            if (kind === "default") continue;
            const codes = model?.errors.get(kind)?.http ?? ERROR_CODES[kind] ?? [];
            const bodyCodes = model?.errors.get(kind)?.codes ?? [];
            const shows = isObj(o) ? [o.show && `${o.show} を出す`, o.transition && `画面を ${o.transition} にする`].filter(Boolean).join("、") : "";
            add({ ...base, id: `BT-${elId}-error-${kind}`, statement: `${rt} が ${kind}${codes.length ? `（${codes.join("/")}）` : ""} で断られたら${shows ? ` ${shows}` : "、その扱いをする"}`, level: "component", safety: [], expect: "sends", request: r, when: { errorKind: kind, codes, bodyCodes } });
          }
        }
      }
    }
  }
  return out;
}

const NOT_SENT = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\S+)\s*は送信されない/;

/** The device state fields a case's status mock sets up (the first mocked response of the state source). */
function snapshot(c: CaseLike, model: DeviceModel | null, operations: Map<string, Operation>): Obj | null {
  const src = model?.stateSource ? operations.get(model.stateSource.call) : undefined;
  if (!src) return null;
  const pat = pathPattern(src.path);
  for (const m of Array.isArray(c.mockApi) ? c.mockApi : []) {
    if (!isObj(m) || m.method !== src.method || typeof m.path !== "string" || !pat.test(m.path.split("?")[0])) continue;
    return isObj(m.body) ? m.body : null;
  }
  return null;
}

const atPath = (body: Obj, path: string | undefined) =>
  (path ?? "$")
    .replace(/^\$\.?/, "")
    .split(".")
    .filter(Boolean)
    .reduce<unknown>((v, k) => (isObj(v) ? v[k] : undefined), body);

/** Fills `cases` of each perspective from the converted acceptance cases. */
export function matchCases(perspectives: Perspective[], cases: CaseLike[], model: DeviceModel | null, operations: Map<string, Operation>, tables: GenerateInput["tables"]): void {
  const staleEls = new Set<string>();
  for (const t of tables)
    if (isObj(t.raw) && isObj(t.raw.screens))
      for (const s of Object.values(t.raw.screens))
        if (isObj(s) && isObj(s.elements)) for (const [id, el] of Object.entries(s.elements)) if (isObj(el) && typeof el.visibleWhen === "string" && /device\.stale/.test(el.visibleWhen)) staleEls.add(id);
  const sent = (c: CaseLike, r: Request) => {
    const pat = pathPattern(r.path);
    return (Array.isArray(c.expectedApi) ? c.expectedApi : []).some((e) => isObj(e) && e.method === r.method && typeof e.path === "string" && pat.test(e.path.split("?")[0]));
  };
  const lines = (c: CaseLike) => [...strings(c.expectedUi), ...(typeof c.notes === "string" ? c.notes.split("\n") : [])];
  for (const p of perspectives) {
    // "In every state" is not something one case shows by pressing once; only a spec that names the id counts for it.
    if (p.id.endsWith("-always")) continue;
    for (const c of cases) {
      const refs = new Set(strings(c.uiRefs));
      if (!refs.has(p.element)) continue;
      const snap = snapshot(c, model, operations);
      let ok = true;
      if (p.expect === "sends") {
        ok = !p.request || sent(c, p.request);
        if (ok && p.when.ok) ok = refs.has(p.when.ok);
        if (ok && p.when.stale) ok = [...staleEls].some((e) => refs.has(e));
        if (ok && p.when.errorKind && p.request) {
          const pat = pathPattern(p.request.path);
          const codes = p.when.codes ?? [];
          ok = (Array.isArray(c.mockApi) ? c.mockApi : []).some(
            (m) =>
              isObj(m) &&
              m.method === p.request?.method &&
              typeof m.path === "string" &&
              pat.test(m.path.split("?")[0]) &&
              codes.includes(String(m.status)) &&
              (!p.when.bodyCodes?.length || (isObj(m.body) && p.when.bodyCodes.includes(String(m.body.code)))),
          );
        }
      } else if (p.expect === "not-sent") {
        const r = p.request;
        const notSent = lines(c).some((l) => {
          const m = NOT_SENT.exec(l);
          return !!m && !!r && m[1] === r.method && pathPattern(r.path).test(m[2].split("?")[0]);
        });
        const disabled = lines(c).some((l) => l.includes(`@${p.element}`) && /無効|押せない|disabled/i.test(l));
        ok = notSent || disabled || (!!r && !sent(c, r));
        if (ok && p.when.state) ok = !!snap && atPath(snap, model?.stateSource?.path) === p.when.state;
        if (ok && p.when.field) ok = !!snap && snap[p.when.field] === false;
        if (ok && p.when.stale) ok = [...staleEls].some((e) => refs.has(e)) || lines(c).some((l) => /通信が途絶|stale/i.test(l));
        if (ok && p.when.cancel) ok = refs.has(p.when.cancel);
        if (ok && p.when.sending) ok = (Array.isArray(c.expectedApi) ? c.expectedApi : []).some((e) => isObj(e) && !(r && e.method === r.method && typeof e.path === "string" && pathPattern(r.path).test(e.path.split("?")[0])));
      }
      if (ok) p.cases.push(String(c.id));
    }
  }
}

const SPEC_FILE = /\.(spec|e2e-spec|e2e|cy|test)\.ts$/;
const SKIP = new Set(["node_modules", "dist", "coverage", ".angular", ".git", "aidlc", "test-results", "playwright-report"]);
export const BT_ID = /BT-[a-z0-9][A-Za-z0-9-]*[A-Za-z0-9]/g;

/** Spec files under the given directories (or the files themselves). */
export function specFiles(paths: string[]): string[] {
  const out: string[] = [];
  const walk = (p: string) => {
    let st: ReturnType<typeof statSync>;
    try {
      st = statSync(p);
    } catch {
      return;
    }
    if (st.isFile()) {
      if (SPEC_FILE.test(p)) out.push(p);
      return;
    }
    for (const name of readdirSync(p).sort()) if (!SKIP.has(name) && !name.startsWith(".")) walk(join(p, name));
  };
  for (const p of paths) walk(p);
  return out;
}

// Only the title of a running test counts: a comment, a skipped or a to-do test does not check anything.
const COMMENT = /^\s*(\/\/|\/\*|\*)/;
const NOT_RUN = /\b(xit|xdescribe|xtest|xcontext)\s*\(|\.(skip|todo|fixme)\s*\(/;
const TEST_CALL = /\b(it|test|describe|context|scenario)(\.only)?\s*\(/;
const testTitleLine = (l: string) => !COMMENT.test(l) && !NOT_RUN.test(l) && TEST_CALL.test(l);

/** Fills `specs` of each perspective, and returns the ids specs name that no perspective has. */
export function matchSpecs(perspectives: Perspective[], files: string[], projectDir: string): { file: string; id: string }[] {
  const byId = new Map(perspectives.map((p) => [p.id, p]));
  const unknown: { file: string; id: string }[] = [];
  for (const f of files) {
    if (!existsSync(f)) continue;
    const rel = relative(projectDir, f).split("\\").join("/");
    for (const m of readFileSync(f, "utf-8").split("\n").filter(testTitleLine).join("\n").matchAll(BT_ID)) {
      const p = byId.get(m[0]);
      if (p) {
        if (!p.specs.includes(rel)) p.specs.push(rel);
      } else if (!unknown.some((u) => u.file === rel && u.id === m[0])) unknown.push({ file: rel, id: m[0] });
    }
  }
  return unknown;
}

/** Errors for safety perspectives no case or spec covers (only when specs were given), warnings for the rest. */
export function coverageFindings(perspectives: Perspective[], opts: { cases: boolean; specs: boolean }, unknownSpecIds: { file: string; id: string }[]): Finding[] {
  const out: Finding[] = [];
  // Acceptance cases alone are not expected to cover every perspective (the unit and E2E specs do): the table shows the gaps.
  if (!opts.specs) return out;
  for (const p of perspectives) {
    if (p.cases.length || p.specs.length) continue;
    const by = [opts.cases && "acceptance case", opts.specs && "spec"].filter(Boolean).join(" or ");
    const fix = `add a test titled "${p.id} ..."`;
    if (p.safety.length) out.push({ level: "error", where: p.id, message: `${p.safety.join(", ")}: no ${by} covers "${p.statement}"; ${fix}` });
    else out.push({ level: "warning", where: p.id, message: `no ${by} covers "${p.statement}"${p.safety.length ? ` (${p.safety.join(", ")})` : ""}` });
  }
  for (const u of unknownSpecIds) out.push({ level: "warning", where: u.file, message: `${u.id} is not a perspective of the binding table any more (the binding changed; update or remove the test)` });
  return out;
}

/** The perspectives as a Markdown table per screen. */
export function renderPerspectives(perspectives: Perspective[], opts: { cases: boolean; specs: boolean }): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const lines = ["# Test perspectives from the binding table", "", "aidlc angular-binding-tests が対応表（と装置モデル）から書く。手で直さない。テストの題名に ID（`BT-…`）を入れると、その観点を確かめたことになる。", ""];
  const safety = perspectives.filter((p) => p.safety.length).length;
  const uncovered = perspectives.filter((p) => !p.cases.length && !p.specs.length);
  lines.push(`${perspectives.length} perspective(s), ${safety} of them behind a safety rule.`);
  if (opts.cases || opts.specs) lines.push(`Covered by ${[opts.cases && "acceptance cases", opts.specs && "specs"].filter(Boolean).join(" or ")}: ${perspectives.length - uncovered.length}; not covered: ${uncovered.length} (${uncovered.filter((p) => p.safety.length).length} behind a safety rule).`);
  for (const screen of [...new Set(perspectives.map((p) => p.screen))]) {
    lines.push("", `## ${screen}`, "", "| ID | Element | Perspective | Level | Safety | Acceptance cases | Specs |", "| --- | --- | --- | --- | --- | --- | --- |");
    for (const p of perspectives.filter((x) => x.screen === screen))
      lines.push(
        `| \`${p.id}\` | \`${p.element}\` | ${cell(p.statement)} | ${p.level} | ${p.safety.join(", ") || "-"} | ${opts.cases ? p.cases.join(", ") || "**none**" : "not checked"} | ${opts.specs ? p.specs.join(", ") || "**none**" : "not checked"} |`,
      );
  }
  return lines.join("\n");
}
