// angular-openapi-lib.ts — the OpenAPI draft check (angular plugin).
//
// A device-control GUI often starts without an OpenAPI document: only a command
// list, screen actions, existing services, notes and captured responses. An agent
// drafts the document from them, and two extension keys keep the draft honest:
//
//   x-draft-source  where a part of the document came from (file and place)
//   x-review        what a person still has to decide (a question, or a map with
//                   question / options / safety / owner); the person removes it
//                   once decided
//
// This check reads one or more OpenAPI documents on their own (no device model
// needed), reports what a device GUI cannot be built on (no operationId, a
// duplicate one, a write without an error response, unbounded numbers, ...) and
// lists every `x-review` still open. An open mark is an error, so a draft never
// passes as a confirmed input. The device model check uses `reviewMarks` too.
import type { CheckResult, Finding } from "./angular-bindings-lib.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const METHODS = ["get", "put", "post", "patch", "delete", "head", "options", "trace"] as const;
const WRITE = new Set(["put", "post", "patch", "delete"]);
const OPERATION_ID = /^[a-z][A-Za-z0-9]*$/;

export interface ReviewMark {
  file: string;
  where: string;
  question: string;
  options: string[];
  safety: boolean;
  owner: string;
  source: string;
}

export interface OpenApiDoc {
  file: string;
  doc: unknown;
}

const seg = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`);

/** Every open `x-review` mark of a document, with the nearest `x-draft-source` above or beside it. */
export function reviewMarks(doc: unknown, file: string): ReviewMark[] {
  const marks: ReviewMark[] = [];
  const seen = new Set<unknown>();
  const walk = (v: unknown, at: string, source: string, sourceAt: string) => {
    if (typeof v === "object" && v !== null) {
      if (seen.has(v)) return;
      seen.add(v);
    }
    if (Array.isArray(v)) {
      for (const [i, x] of v.entries()) walk(x, `${at}[${i}]`, source, sourceAt);
      return;
    }
    if (!isObj(v)) return;
    const own = typeof v["x-draft-source"] === "string";
    const here = own ? (v["x-draft-source"] as string) : source;
    const hereAt = own ? at : sourceAt;
    if ("x-review" in v) {
      // Any x-review key is open, whatever its value: a mark closes only when a person's answer is applied and the key deleted.
      const r = v["x-review"];
      const m = isObj(r) ? r : {};
      const empty = r === null || r === undefined || r === false || r === "";
      const list = (x: unknown) => (Array.isArray(x) ? x.map(String) : x === undefined ? [] : [String(x)]);
      marks.push({
        file,
        where: at.replace(/^\./, "") || "(document)",
        question: empty
          ? "(an empty x-review: quote the question, since an unquoted # starts a YAML comment)"
          : typeof r === "string"
            ? r
            : typeof m.question === "string"
              ? m.question
              : JSON.stringify(r),
        options: list(m.options),
        safety: m.safety === true,
        owner: typeof m.owner === "string" ? m.owner : "",
        source: own || !here ? here : `${here} (from ${hereAt.replace(/^\./, "") || "the document"})`,
      });
    }
    for (const [k, x] of Object.entries(v)) if (k !== "x-review") walk(x, `${at}${seg(k)}`, here, hereAt);
  };
  walk(doc, "", "", "");
  return marks;
}

/** Follows a local `#/components/...` reference (one document only); returns the target or the value itself. */
function deref(doc: Obj, v: unknown, seen = new Set<string>()): unknown {
  if (!isObj(v) || typeof v.$ref !== "string" || !v.$ref.startsWith("#/") || seen.has(v.$ref)) return v;
  seen.add(v.$ref);
  let cur: unknown = doc;
  for (const part of v.$ref.slice(2).split("/")) cur = isObj(cur) ? cur[part.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined;
  return deref(doc, cur, seen);
}

/** Numeric fields of a schema (properties, nested objects, array items) that have no minimum or maximum. */
function unbounded(doc: Obj, schema: unknown, at: string, out: string[], depth = 0): void {
  const s = deref(doc, schema);
  if (!isObj(s) || depth > 6) return;
  const types = Array.isArray(s.type) ? s.type : [s.type];
  const low = s.minimum !== undefined || typeof s.exclusiveMinimum === "number";
  const high = s.maximum !== undefined || typeof s.exclusiveMaximum === "number";
  if (types.some((t) => t === "number" || t === "integer") && !Array.isArray(s.enum) && s.const === undefined && (!low || !high)) out.push(at || "(body)");
  if (isObj(s.properties)) for (const [k, p] of Object.entries(s.properties)) unbounded(doc, p, at ? `${at}.${k}` : k, out, depth + 1);
  if (s.items !== undefined) unbounded(doc, s.items, `${at}[]`, out, depth + 1);
  for (const key of ["allOf", "oneOf", "anyOf"]) if (Array.isArray(s[key])) for (const x of s[key] as unknown[]) unbounded(doc, x, at, out, depth + 1);
}

/** True when a response declares a JSON body whose schema has a `code` property. */
function hasErrorCode(doc: Obj, response: unknown): boolean {
  const r = deref(doc, response);
  if (!isObj(r) || !isObj(r.content)) return false;
  for (const media of Object.values(r.content)) {
    const s = deref(doc, isObj(media) ? media.schema : undefined);
    const seen = new Set<unknown>();
    const props = (x: unknown): boolean => {
      const t = deref(doc, x);
      if (!isObj(t) || seen.has(t)) return false;
      seen.add(t);
      if (isObj(t.properties) && "code" in t.properties) return true;
      return ["allOf", "oneOf", "anyOf"].some((k) => Array.isArray(t[k]) && (t[k] as unknown[]).some(props));
    };
    if (props(s)) return true;
  }
  return false;
}

export function checkOpenApi(docs: OpenApiDoc[]): { result: CheckResult; marks: ReviewMark[]; operations: number } {
  const findings: Finding[] = [];
  const err = (where: string, message: string) => findings.push({ level: "error", where, message });
  const warn = (where: string, message: string) => findings.push({ level: "warning", where, message });
  const ids = new Map<string, string>();
  const marks: ReviewMark[] = [];
  let operations = 0;
  for (const { file, doc } of docs) {
    if (!isObj(doc)) {
      err(file, "the file must be a YAML or JSON map");
      continue;
    }
    if (typeof doc.openapi !== "string" || !/^3\./.test(doc.openapi)) err(`${file}: openapi`, "declare `openapi: 3.0.3` (or another 3.x)");
    if (!Array.isArray(doc.servers) || doc.servers.length === 0) warn(`${file}: servers`, "no servers: say the base path the GUI calls (servers: [{ url: /api/v1 }])");
    if (!isObj(doc.paths) || Object.keys(doc.paths).length === 0) {
      err(`${file}: paths`, "no paths");
      marks.push(...reviewMarks(doc, file));
      continue;
    }
    for (const [p, raw] of Object.entries(doc.paths)) {
      const item = deref(doc, raw);
      if (!isObj(item)) continue;
      for (const method of METHODS) {
        const op = item[method];
        if (!isObj(op)) continue;
        operations++;
        const at = `${file}: paths${seg(p)}.${method}`;
        const id = op.operationId;
        if (typeof id !== "string" || !id.trim()) err(at, "no operationId: the GUI, the device model and the tests name operations by it");
        else {
          if (!OPERATION_ID.test(id)) warn(`${at}.operationId`, `"${id}" is not lowerCamelCase (verb + object, such as startRun)`);
          const first = ids.get(id);
          if (first) err(`${at}.operationId`, `"${id}" is already the operationId of ${first}`);
          else ids.set(id, `${method.toUpperCase()} ${p}`);
        }
        const responses = isObj(op.responses) ? op.responses : {};
        const codes = Object.keys(responses);
        if (codes.length === 0) err(`${at}.responses`, "no responses");
        else if (!codes.some((c) => /^2(\d\d|XX)$/i.test(c))) warn(`${at}.responses`, "no 2xx response");
        if (WRITE.has(method)) {
          const errors = codes.filter((c) => /^[45](\d\d|XX)$/i.test(c) || c === "default");
          if (errors.length === 0) warn(`${at}.responses`, "a command with no error response: say how the device refuses it (409 for a wrong state or an interlock, 400 for a bad value, 503 when busy)");
          for (const c of errors) if (!hasErrorCode(doc, responses[c])) warn(`${at}.responses.${c}`, "no `code` in the error body: the GUI cannot tell refusals with the same status apart");
          const body = deref(doc, op.requestBody);
          if (isObj(body) && isObj(body.content))
            for (const media of Object.values(body.content)) {
              const out: string[] = [];
              unbounded(doc, isObj(media) ? media.schema : undefined, "", out);
              for (const f of out) warn(`${at}.requestBody`, `the number ${f} has no minimum and maximum: say the range the device accepts`);
            }
        }
      }
    }
    marks.push(...reviewMarks(doc, file));
  }
  for (const m of marks) err(`${m.file}: ${m.where}`, `still marked for review (x-review)${m.safety ? " [safety]" : ""}: ${m.question}`);
  const errors = findings.filter((f) => f.level === "error");
  return {
    result: {
      pass: errors.length === 0,
      findings_count: errors.length,
      findings: errors,
      warnings: findings.filter((f) => f.level === "warning"),
      checked: docs.length ? ["contract"] : [],
      not_checked: [],
    },
    marks,
    operations,
  };
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** The open review marks as a table people answer in, safety first. */
export function renderReview(marks: ReviewMark[], title = "OpenAPI"): string {
  const rows = [...marks].sort((a, b) => Number(b.safety) - Number(a.safety));
  const lines = [
    `# ${title}: open review items`,
    "",
    `${rows.length} item(s). Answer each one, change the document, then delete its \`x-review\`.`,
    "",
    "| # | Safety | File | Where | Question | Options | Owner | Source | Answer |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  rows.forEach((m, i) => {
    lines.push(`| ${i + 1} | ${m.safety ? "yes" : ""} | ${cell(m.file)} | \`${cell(m.where)}\` | ${cell(m.question)} | ${cell(m.options.join(" / "))} | ${cell(m.owner)} | ${cell(m.source)} |  |`);
  });
  return lines.join("\n");
}
