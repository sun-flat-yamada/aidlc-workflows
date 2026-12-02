// angular-cases-lib.ts — human-written acceptance cases to structured JSON (angular plugin).
//
// Ported from an Angular AI-DLC SDK's Excel converter: header detection with
// English and Japanese column names, numbered steps, mocked API responses,
// expected UI / CSS / API requests and `@ui-id` references. A grid comes from
// angular-xlsx.ts (.xlsx), a CSV parser or a Markdown table; test-first cases
// written as perspectives, conditions and items come from JSON / YAML
// (parseStructured) or a Markdown document of headings and labelled lists
// (parseMarkdownDocument). Every form goes through one alias table and one case
// builder, so the same cases give the same result. The optional perspective,
// conditions and requirements are left out when empty, which keeps the hash of
// cases from a table unchanged. The case hash covers `cases` only, so an edited
// expected value is detected. Self-contained (no core import, no dependency;
// YAML is Bun's built-in Bun.YAML).
import { createHash } from "node:crypto";
import type { Sheet } from "./angular-xlsx.ts";

export interface ApiRequestExpectation {
  method: string;
  path: string;
  body?: unknown;
  raw: string;
}
export interface ApiMockResponse {
  method: string;
  path: string;
  status: number;
  body?: unknown;
  raw: string;
}
export interface CssExpectation {
  selector?: string;
  property: string;
  value: string;
  raw: string;
}
export interface TestStep {
  no: number;
  action: string;
}
export interface AcceptanceCase {
  id: string;
  sheet: string;
  row: number;
  category: string;
  title: string;
  priority: string;
  preconditions: string[];
  initialDeviceState: Record<string, string>;
  mockApi: ApiMockResponse[];
  steps: TestStep[];
  expectedUi: string[];
  expectedCss: CssExpectation[];
  expectedApi: ApiRequestExpectation[];
  uiRefs: string[];
  notes: string;
  /** Test perspective (観点) the case belongs to; absent when none. */
  perspective?: string;
  /** Test conditions (条件), inherited ones first, referenced ids expanded to "<id>: <text>"; absent when none. */
  conditions?: string[];
  /** Requirement ids the case verifies; absent when none. */
  requirements?: string[];
}
export interface CaseFile {
  schemaVersion: 1;
  generatedAt: string;
  sources: { file: string; sha256: string; sheets: string[] }[];
  casesSha256: string;
  cases: AcceptanceCase[];
  warnings: string[];
}

export type CaseField =
  | "id"
  | "category"
  | "title"
  | "priority"
  | "preconditions"
  | "initialDeviceState"
  | "mockApi"
  | "steps"
  | "expectedUi"
  | "expectedCss"
  | "expectedApi"
  | "notes"
  | "perspective"
  | "conditions"
  | "requirements";

export const CASE_FIELDS: CaseField[] = [
  "id", "category", "title", "priority", "preconditions", "initialDeviceState",
  "mockApi", "steps", "expectedUi", "expectedCss", "expectedApi", "notes",
  "perspective", "conditions", "requirements",
];

/** Header names (English / Japanese). Matching ignores case, spacing and full-width forms. */
export const DEFAULT_HEADER_ALIASES: Record<CaseField, string[]> = {
  id: ["test id", "case id", "id", "テストid", "テストno", "テスト番号", "項番", "ケースid"],
  category: ["category", "feature", "大項目", "機能", "分類"],
  title: ["title", "test item", "test name", "name", "テスト項目", "確認項目", "試験項目", "中項目", "テスト名", "項目", "項目名"],
  priority: ["priority", "優先度", "重要度"],
  preconditions: ["preconditions", "precondition", "前提条件"],
  initialDeviceState: ["initial device state", "device state", "initial state", "機器初期状態", "初期状態", "機器状態"],
  mockApi: ["api responses", "mock responses", "api mock", "api応答", "モック応答", "api応答(モック)"],
  steps: ["steps", "procedure", "operation", "操作手順", "手順", "フロントパネル操作手順"],
  expectedUi: ["expected ui", "expected display", "expected result", "expected results", "expected", "期待画面表示", "期待結果", "期待値(画面)", "期待値"],
  expectedCss: ["expected css", "expected style", "期待css状態", "期待css", "期待スタイル"],
  expectedApi: ["expected api request", "expected request", "expected api", "期待apiリクエスト", "期待api"],
  notes: ["notes", "remarks", "備考"],
  perspective: ["perspective", "viewpoint", "test perspective", "test viewpoint", "観点", "テスト観点", "試験観点", "確認観点"],
  conditions: ["conditions", "condition", "test conditions", "test condition", "条件", "テスト条件", "試験条件", "入力条件"],
  requirements: ["requirements", "requirement", "requirement id", "requirement ids", "requirement ref", "要件", "要件id", "要求", "要求id", "要求仕様id", "トレース"],
};

export function normalizeHeader(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_　]+/g, " ")
    .replace(/\s*\(\s*/g, "(")
    .replace(/\s*\)\s*/g, ")")
    .trim();
}

export function hashCases(cases: readonly AcceptanceCase[]): string {
  return createHash("sha256").update(JSON.stringify(cases)).digest("hex");
}

export function sha256(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

/** Splits a multi-line cell into items without list markers (`1.`, `(2)`, `①`, `・`, `-`). */
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^(?:\(?\d+[.)．）]|[①-⑳]|[・\-*•])\s*/u, "").trim())
    .filter((l) => l.length > 0);
}

function parseJsonLoose(text: string | undefined): unknown {
  if (!text?.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text.trim();
  }
}

const METHOD = "(GET|POST|PUT|PATCH|DELETE)";

export function parseApiRequests(text: string): ApiRequestExpectation[] {
  const re = new RegExp(`^${METHOD}\\s+(\\S+)\\s*(.*)$`, "i");
  return splitLines(text).flatMap((line) => {
    const m = re.exec(line);
    if (!m) return [];
    const body = parseJsonLoose(m[3]);
    return [{ method: m[1].toUpperCase(), path: m[2], ...(body !== undefined ? { body } : {}), raw: line }];
  });
}

export function parseApiMocks(text: string): ApiMockResponse[] {
  const re = new RegExp(`^${METHOD}\\s+(\\S+)\\s*(?:->|→|=>)\\s*(\\d{3})\\s*(.*)$`, "i");
  return splitLines(text).flatMap((line) => {
    const m = re.exec(line);
    if (!m) return [];
    const body = parseJsonLoose(m[4]);
    return [{ method: m[1].toUpperCase(), path: m[2], status: Number(m[3]), ...(body !== undefined ? { body } : {}), raw: line }];
  });
}

export function parseCss(text: string): CssExpectation[] {
  return splitLines(text).flatMap((line) => {
    const block = /^(.+?)\s*\{\s*([\w-]+)\s*:\s*(.+?)\s*;?\s*\}$/.exec(line);
    if (block) return [{ selector: block[1].trim(), property: block[2], value: block[3], raw: line }];
    const decl = /^([\w-]+)\s*:\s*(.+?)\s*;?$/.exec(line);
    return decl ? [{ property: decl[1], value: decl[2], raw: line }] : [];
  });
}

export function parseKeyValues(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of splitLines(text)) {
    const m = /^([^=:：]+)[=:：](.*)$/.exec(line);
    if (m) out[m[1].trim()] = m[2].trim();
  }
  return out;
}

/** `@ui-id` references (`@save-button`); e-mail-like text is ignored. */
export function extractUiRefs(...texts: string[]): string[] {
  return [...new Set(texts.flatMap((t) => [...t.matchAll(/(?<![\w.])@([a-z][a-z0-9-]*)/g)].map((m) => m[1])))];
}

export function parseSteps(text: string): TestStep[] {
  return splitLines(text).map((action, i) => ({ no: i + 1, action }));
}

export function buildAliasMap(extra: Partial<Record<CaseField, string[]>> = {}): Map<string, CaseField> {
  const map = new Map<string, CaseField>();
  // The field names themselves (`expectedApi`, `mockApi`) too, as JSON / YAML keys usually spell them.
  for (const field of CASE_FIELDS) for (const n of [field, ...DEFAULT_HEADER_ALIASES[field], ...(extra[field] ?? [])]) map.set(normalizeHeader(n), field);
  return map;
}

/** The header row (within the first 15 rows): it names an id, the steps and at least one more column. */
export function detectHeader(sheet: Sheet, aliases: Map<string, CaseField>): { row: number; columns: Map<number, CaseField> } | undefined {
  for (let r = 0; r < Math.min(sheet.rows.length, 15); r++) {
    const columns = new Map<number, CaseField>();
    (sheet.rows[r] ?? []).forEach((cell, col) => {
      const field = aliases.get(normalizeHeader(cell ?? ""));
      if (field && ![...columns.values()].includes(field)) columns.set(col, field);
    });
    const fields = new Set(columns.values());
    // Test-first items may have no steps yet: an expected result or a condition marks the case table too.
    const body = fields.has("steps") || fields.has("expectedUi") || fields.has("conditions");
    if (fields.has("id") && body && fields.size >= 3) return { row: r, columns };
  }
  return undefined;
}

export interface ParseResult {
  cases: AcceptanceCase[];
  warnings: string[];
  sheets: string[];
}

/** One case from field text. Every input form ends here, so the same fields give the same case. */
export function buildCase(raw: Partial<Record<CaseField, string>>, sheet: string, row: number, warnings: string[]): AcceptanceCase {
  const id = raw.id ?? "";
  const c: AcceptanceCase = {
    id,
    sheet,
    row,
    category: raw.category ?? "",
    title: raw.title ?? "",
    priority: raw.priority ?? "",
    preconditions: splitLines(raw.preconditions ?? ""),
    initialDeviceState: parseKeyValues(raw.initialDeviceState ?? ""),
    mockApi: parseApiMocks(raw.mockApi ?? ""),
    steps: parseSteps(raw.steps ?? ""),
    expectedUi: splitLines(raw.expectedUi ?? ""),
    expectedCss: parseCss(raw.expectedCss ?? ""),
    expectedApi: parseApiRequests(raw.expectedApi ?? ""),
    uiRefs: extractUiRefs(raw.preconditions ?? "", raw.steps ?? "", raw.expectedUi ?? "", raw.expectedCss ?? "", raw.conditions ?? ""),
    notes: raw.notes ?? "",
  };
  // Left out when empty, so a case read from a table hashes as it always has.
  const perspective = (raw.perspective ?? "").trim();
  if (perspective) c.perspective = perspective;
  const conditions = splitLines(raw.conditions ?? "");
  if (conditions.length) c.conditions = conditions;
  const requirements = splitRequirements(raw.requirements ?? "");
  if (requirements.length) c.requirements = requirements;
  if (c.steps.length === 0) warnings.push(`${id}: no steps`);
  if (!c.expectedUi.length && !c.expectedCss.length && !c.expectedApi.length) warnings.push(`${id}: no expected result (UI / CSS / API)`);
  const unparsedApi = splitLines(raw.expectedApi ?? "").length - c.expectedApi.length;
  if (unparsedApi > 0) warnings.push(`${id}: ${unparsedApi} expected API line(s) not in "METHOD /path {json}" form`);
  const unparsedMock = splitLines(raw.mockApi ?? "").length - c.mockApi.length;
  if (unparsedMock > 0) warnings.push(`${id}: ${unparsedMock} API response line(s) not in "METHOD /path -> 200 {json}" form`);
  return c;
}

/** Requirement ids, one per line or separated by commas. */
export function splitRequirements(text: string): string[] {
  return [...new Set(splitLines(text).flatMap((l) => l.split(/\s*[,、，;；]\s*/)).map((t) => t.trim()).filter(Boolean))];
}

/** The rows of one table below its header, with the category and perspective carried down merged or blank cells. */
function readTable(
  sheet: Sheet,
  header: { row: number; columns: Map<number, CaseField> },
  where: (rowNo: number) => string,
  warnings: string[],
  emit: (raw: Partial<Record<CaseField, string>>, rowNo: number) => void,
): void {
  let category = "";
  let perspective = "";
  for (let r = header.row + 1; r < sheet.rows.length; r++) {
    const row = sheet.rows[r] ?? [];
    const raw: Partial<Record<CaseField, string>> = {};
    for (const [col, field] of header.columns) raw[field] = (row[col] ?? "").trim();
    const rowNo = r + 1;
    // A category is often merged or left blank below the first row of its group;
    // a new category starts a new perspective group, so a merged perspective does not leak into it.
    if (raw.category && raw.category !== category) {
      category = raw.category;
      perspective = "";
    }
    if (raw.perspective) perspective = raw.perspective;
    if (!raw.id) {
      if (raw.steps || raw.expectedUi) warnings.push(`${where(rowNo)}: row has content but no test ID - skipped`);
      continue;
    }
    emit({ ...raw, category, ...(perspective ? { perspective } : {}) }, rowNo);
  }
}

export function parseSheets(sheets: Sheet[], options: { sheets?: string[]; aliases?: Partial<Record<CaseField, string[]>> } = {}): ParseResult {
  const aliases = buildAliasMap(options.aliases);
  const result: ParseResult = { cases: [], warnings: [], sheets: [] };
  const seen = new Set<string>();
  for (const sheet of sheets) {
    if (options.sheets?.length && !options.sheets.includes(sheet.name)) continue;
    const header = detectHeader(sheet, aliases);
    if (!header) {
      if (options.sheets?.length) result.warnings.push(`Sheet "${sheet.name}": no header row found`);
      continue;
    }
    result.sheets.push(sheet.name);
    readTable(sheet, header, (rowNo) => `${sheet.name}!R${rowNo}`, result.warnings, (raw, rowNo) => {
      const id = raw.id ?? "";
      if (seen.has(id)) {
        result.warnings.push(`${sheet.name}!R${rowNo}: duplicate test ID "${id}" - skipped`);
        return;
      }
      seen.add(id);
      result.cases.push(buildCase(raw, sheet.name, rowNo, result.warnings));
    });
  }
  return result;
}

/** RFC 4180 CSV (quoted fields may hold commas, quotes and line breaks); a BOM is dropped. */
export function parseCsv(text: string, name = "csv", delimiter = ","): Sheet {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return { name, rows };
}

/** Markdown pipe tables; `<br>` in a cell is a line break, `\|` a literal pipe. */
export function parseMarkdownTables(text: string, name = "md"): Sheet {
  const rows: string[][] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const t = line.trim();
    if (!t.startsWith("|")) continue;
    const cells = t.replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").replace(/<br\s*\/?>/gi, "\n").trim());
    if (cells.every((c) => /^:?-{3,}:?$/.test(c))) continue;
    rows.push(cells);
  }
  return { name, rows };
}

// ---------------------------------------------------------------------------
// Test-first cases: perspectives (観点) -> conditions (条件) -> items (項目).
// A scope carries what a perspective or group says for every item below it.

type RawFields = Partial<Record<CaseField, string>>;

interface Scope {
  category: string;
  perspective: string;
  priority: string;
  preconditions: string[];
  /** Conditions every item below inherits. */
  conditions: string[];
  requirements: string[];
  /** Conditions defined by id for items to refer to; `mark` records that one was used. */
  defs: Map<string, { text: string; mark: () => void }>;
}

const ROOT_SCOPE: Scope = { category: "", perspective: "", priority: "", preconditions: [], conditions: [], requirements: [], defs: new Map() };

/** `C-01: text` defines a condition; the id is a letter, then letters, digits, `-`, `_` or `.`, with a digit or a separator in it. */
const CONDITION_DEF = /^([A-Za-z][A-Za-z0-9]*(?:[-_.][A-Za-z0-9]+)+|[A-Za-z]+[0-9]+)\s*[:：]\s*(.+)$/;

const uniq = (items: string[]) => [...new Set(items)];

/**
 * The scope below a perspective or group. Its own condition lines of the form
 * `<id>: <text>` are definitions items refer to by id; other lines are
 * inherited by every item below.
 */
function childScope(parent: Scope, raw: RawFields, over: { category?: string; perspective?: string }, used: Set<string>): Scope {
  const defs = new Map(parent.defs);
  const inherited: string[] = [];
  for (const line of splitLines(raw.conditions ?? "")) {
    const m = CONDITION_DEF.exec(line);
    if (m) defs.set(m[1], { text: m[2].trim(), mark: () => used.add(m[1]) });
    else inherited.push(...expandConditions(line, parent.defs));
  }
  return {
    category: over.category ?? (raw.category || parent.category),
    perspective: over.perspective ?? (raw.perspective || parent.perspective),
    priority: raw.priority || parent.priority,
    preconditions: uniq([...parent.preconditions, ...splitLines(raw.preconditions ?? "")]),
    conditions: uniq([...parent.conditions, ...inherited]),
    requirements: uniq([...parent.requirements, ...splitRequirements(raw.requirements ?? "")]),
    defs,
  };
}

/** Condition ids defined in `raw` that `used` does not hold. */
function unusedDefs(raw: RawFields, used: Set<string>): string[] {
  return splitLines(raw.conditions ?? "").flatMap((l) => {
    const m = CONDITION_DEF.exec(l);
    return m && !used.has(m[1]) ? [m[1]] : [];
  });
}

/** An item's condition lines with each referenced id (`C-01`, `C-01, C-02`) expanded to `<id>: <text>`. */
function expandConditions(text: string, defs: Scope["defs"]): string[] {
  const out: string[] = [];
  for (const line of splitLines(text)) {
    const tokens = line.split(/\s*[,、，]\s*/).filter(Boolean);
    const found = tokens.map((t) => defs.get(t));
    if (tokens.length && found.every(Boolean)) {
      tokens.forEach((t, i) => {
        found[i]?.mark();
        out.push(`${t}: ${found[i]?.text}`);
      });
      continue;
    }
    const m = CONDITION_DEF.exec(line);
    if (m) defs.get(m[1])?.mark();
    out.push(line);
  }
  return out;
}

/** One item under a scope: inherited values first, then its own; checks the id once per file. */
function finishCase(raw: RawFields, scope: Scope, sheet: string, row: number, where: string, seen: Set<string>, result: ParseResult): boolean {
  const id = (raw.id ?? "").trim();
  if (!id) {
    if (raw.steps || raw.expectedUi || raw.title) result.warnings.push(`${where}: test item has content but no test ID - skipped`);
    return false;
  }
  if (seen.has(id)) {
    result.warnings.push(`${where}: duplicate test ID "${id}" - skipped`);
    return false;
  }
  seen.add(id);
  const joined = (items: string[]) => items.join("\n");
  const merged: RawFields = {
    ...raw,
    id,
    category: raw.category || scope.category,
    perspective: raw.perspective || scope.perspective,
    priority: raw.priority || scope.priority,
    preconditions: joined(uniq([...scope.preconditions, ...splitLines(raw.preconditions ?? "")])),
    conditions: joined(uniq([...scope.conditions, ...expandConditions(raw.conditions ?? "", scope.defs)])),
    requirements: joined(uniq([...scope.requirements, ...splitRequirements(raw.requirements ?? "")])),
  };
  result.cases.push(buildCase(merged, sheet, row, result.warnings));
  return true;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const CASE_CONTAINERS = new Set(
  ["cases", "case", "items", "item", "tests", "test cases", "test items", "testcases", "ケース", "テストケース", "項目", "テスト項目", "試験項目", "確認項目"].map(normalizeHeader),
);
const PERSPECTIVE_CONTAINERS = new Set(["perspectives", "viewpoints", "観点一覧", "テスト観点一覧"].map(normalizeHeader));
const TEXT_KEYS = ["text", "description", "content", "value", "内容", "説明", "値"];

type Kind = "root" | "group" | "perspective" | "condition" | "case";

function textOf(node: Record<string, unknown>): string {
  for (const k of Object.keys(node)) if (TEXT_KEYS.includes(normalizeHeader(k)) && typeof node[k] === "string") return node[k] as string;
  return "";
}

function jsonText(v: unknown): string {
  return v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
}

/** A structured value as the text a table cell would hold for that field. */
function fieldText(value: unknown, field: CaseField): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((v) => (isRecord(v) ? objectLine(v, field) : String(v))).join("\n");
  if (isRecord(value)) {
    if (field === "initialDeviceState") return Object.entries(value).map(([k, v]) => `${k}=${jsonText(v)}`).join("\n");
    return objectLine(value, field);
  }
  return String(value);
}

function objectLine(o: Record<string, unknown>, field: CaseField): string {
  const str = (k: string) => (o[k] === undefined || o[k] === null ? "" : String(o[k]));
  switch (field) {
    case "mockApi":
      return `${str("method")} ${str("path")} -> ${str("status") || "200"} ${o.body === undefined ? "" : jsonText(o.body)}`.trim();
    case "expectedApi":
      return `${str("method")} ${str("path")} ${o.body === undefined ? "" : jsonText(o.body)}`.trim();
    case "expectedCss":
      return o.selector ? `${str("selector")} { ${str("property")}: ${str("value")} }` : `${str("property")}: ${str("value")}`;
    case "steps":
      return str("action") || textOf(o) || JSON.stringify(o);
    case "conditions": {
      const text = textOf(o) || str("title") || str("name");
      return o.id ? `${str("id")}: ${text}` : text;
    }
    default:
      return textOf(o) || JSON.stringify(o);
  }
}

/** The kind of the objects under a key, or null when the key holds no list of objects. */
function containerKind(key: string, value: unknown, aliases: Map<string, CaseField>): { kind: Kind; nodes: Record<string, unknown>[] } | null {
  const nk = normalizeHeader(key);
  const field = aliases.get(nk);
  const kind: Kind = CASE_CONTAINERS.has(nk)
    ? "case"
    : field === "perspective" || PERSPECTIVE_CONTAINERS.has(nk)
      ? "perspective"
      : field === "conditions"
        ? "condition"
        : "group";
  // A list of objects under any other field (`expectedApi: [{ method, path }]`) is that field's value.
  if (kind === "group" && field) return null;
  if (Array.isArray(value) && value.length > 0 && value.every(isRecord)) return { kind, nodes: value };
  // A map keyed by id (`cases: { ST-001: {...} }`), only under a known container key.
  if (kind !== "group" && isRecord(value) && Object.keys(value).length > 0 && Object.values(value).every(isRecord)) {
    return { kind, nodes: Object.entries(value).map(([id, v]) => ({ id, ...(v as Record<string, unknown>) })) };
  }
  return null;
}

/**
 * Test-first cases from parsed JSON or YAML. Accepts a list of items, an object
 * with an item list (`cases`, `items`, `テスト項目`, ...), or perspectives with
 * conditions and items nested in any depth (`perspectives` / `観点` ->
 * `conditions` / `条件` -> `items` / `項目`). Keys go through the same alias
 * table as column headers, so `期待結果`, `expectedUi` and `expected` are one field.
 */
export function parseStructured(data: unknown, name: string, options: { aliases?: Partial<Record<CaseField, string[]>> } = {}): ParseResult {
  const aliases = buildAliasMap(options.aliases);
  const result: ParseResult = { cases: [], warnings: [], sheets: [name] };
  const seen = new Set<string>();
  let ordinal = 0;

  const walk = (node: Record<string, unknown>, kind: Kind, scope: Scope, path: string): number => {
    const raw: RawFields = {};
    const containers: { kind: Kind; nodes: Record<string, unknown>[]; key: string }[] = [];
    for (const [key, value] of Object.entries(node)) {
      const c = containerKind(key, value, aliases);
      if (c) {
        containers.push({ ...c, key });
        continue;
      }
      const field = aliases.get(normalizeHeader(key));
      if (field) raw[field] = fieldText(value, field);
    }
    const nested = containers.filter((c) => c.kind !== "condition" || c.nodes.some((n) => Object.keys(n).some((k) => containerKind(k, n[k], aliases))));
    const isGroup = kind === "root" || kind === "perspective" || nested.length > 0 || (kind === "group" && !raw.id && containers.length > 0);

    if (!isGroup) {
      // An item: condition objects inside it are its own conditions.
      const own = containers.filter((c) => c.kind === "condition").flatMap((c) => c.nodes.map((n) => objectLine(n, "conditions")));
      if (own.length) raw.conditions = [raw.conditions ?? "", ...own].filter(Boolean).join("\n");
      ordinal++;
      return finishCase(raw, scope, name, ordinal, path || "/", seen, result) ? 1 : 0;
    }

    const label = (id: string | undefined, text: string | undefined) => [id, text].filter((t) => t?.trim()).join(" ");
    const over: { category?: string; perspective?: string } = {};
    if (kind === "perspective") over.perspective = label(raw.id, raw.perspective || raw.title) || scope.perspective;
    else if (kind === "group" && !raw.perspective && (raw.title || raw.category)) over.category = raw.category || raw.title;
    const used = new Set<string>();
    // Condition objects defined here: with an id they are referred to by items; without one every item inherits them.
    const ownConds = containers
      .filter((c) => c.kind === "condition" && !nested.includes(c))
      .flatMap((c) => c.nodes.map((n) => objectLine(n, "conditions")))
      .filter(Boolean);
    // A condition with items under it: its own text is a condition of every item below, not a definition.
    const ownText = kind === "condition" ? "" : (raw.conditions ?? "");
    const groupRaw: RawFields = { ...raw, conditions: [ownText, ...ownConds].filter(Boolean).join("\n") };
    let inner = childScope(scope, groupRaw, over, used);
    if (kind === "condition") {
      const text = raw.conditions || textOf(node) || raw.title || "";
      inner = { ...inner, conditions: uniq([...inner.conditions, raw.id ? `${raw.id}: ${text}` : text]) };
    }
    let count = 0;
    for (const c of nested) {
      c.nodes.forEach((n, i) => {
        count += walk(n, c.kind, inner, `${path}.${c.key}[${i}]`);
      });
    }
    const where = path || "/";
    if (kind === "perspective" && count === 0) result.warnings.push(`${where}: perspective "${over.perspective}" has no test items`);
    for (const id of unusedDefs(groupRaw, used)) result.warnings.push(`${where}: condition "${id}" is not used by any test item`);
    return count;
  };

  if (Array.isArray(data)) walk({ items: data }, "root", ROOT_SCOPE, "");
  else if (isRecord(data)) walk(data, "root", ROOT_SCOPE, "");
  else result.warnings.push(`${name}: expected a list of test items or an object holding them`);
  return result;
}

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;
/** A test ID at the start of a heading: `ST-001 Title`, `[TC_01] Title`, `ST-NET-003: Title` (a digit in it, so `UI-Bindings` is not one). */
const CASE_HEADING = /^\[?(?=[A-Za-z][\w.-]*\d)([A-Za-z][A-Za-z0-9]*[-_][A-Za-z0-9]+(?:[-_.][A-Za-z0-9]+)*)\]?(?:\s*[:：.．)）]\s*|\s+|$)(.*)$/;
/** `観点1 境界値`, `テスト観点 VP-01: 境界値`, `Perspective 2 - Boundaries`. */
const PERSPECTIVE_HEADING = /^(?:(?:テスト|試験|確認)?観点|(?:test\s+)?(?:perspective|viewpoint))(?:\s*[0-9A-Za-z][\w.-]*)?\s*(?:[:：.．\-–]\s*|\s+)\S/iu;

/** `ラベル: 値`, `**ラベル**: 値` or `【ラベル】値` when the label names a field. */
function matchLabel(text: string, aliases: Map<string, CaseField>): { field: CaseField; value: string } | null {
  const bracket = /^【([^】]+)】\s*(.*)$/.exec(text);
  const m = bracket ?? /^(?:\*\*|__)?([^:：*_]{1,40}?)(?:\*\*|__)?\s*[:：]\s*(?:\*\*|__)?\s*(.*)$/.exec(text);
  if (!m) return null;
  const field = aliases.get(normalizeHeader(m[1]));
  return field ? { field, value: m[2].trim() } : null;
}

interface DocBlock {
  level: number;
  raw: Partial<Record<CaseField, string[]>>;
  line: number;
}

/**
 * Test-first cases from a Markdown (or plain-text) document of headings and
 * labelled lines. A heading `観点: <name>` (or `観点1 <name>`, `Perspective:
 * <name>`) opens a perspective; a heading that starts with a test ID
 * (`ST-001 <title>`) or a line `テストID: ST-001` opens an item; a labelled
 * line (`- 手順:`, `**期待結果**:`, `【条件】`) or a heading that is only a
 * label starts a field, and the lines and list items below it are its value.
 * Fields written under a perspective before its items (conditions,
 * requirement ids, priority, preconditions) apply to every item in it; a
 * condition line `<id>: <text>` there is a definition items refer to by id. A
 * table inside the document is read as a case table under the same scope.
 * Other level-2+ headings name the category.
 */
export function parseMarkdownDocument(text: string, name = "md", options: { aliases?: Partial<Record<CaseField, string[]>> } = {}): ParseResult {
  const aliases = buildAliasMap(options.aliases);
  const result: ParseResult = { cases: [], warnings: [], sheets: [name] };
  const seen = new Set<string>();
  const lines = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");

  const docBlock: DocBlock & { used: Set<string> } = { level: 0, raw: {}, line: 0, used: new Set() };
  type Perspective = DocBlock & { name: string; used: Set<string>; count: number };
  type Item = DocBlock & { category: string };
  // Assigned inside the closures below too, so reads go through these getters (TS does not track closure writes).
  let perspective: Perspective | null = null;
  let item: Item | null = null;
  const openNow = (): Item | null => item;
  const perspectiveNow = (): Perspective | null => perspective;
  let field: CaseField | null = null;
  let category = "";
  let headingLevel = 0;

  const flat = (raw: DocBlock["raw"]): RawFields => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (v ?? []).join("\n")]));
  const scopeFor = (cat: string): Scope => {
    const docScope = childScope(ROOT_SCOPE, flat(docBlock.raw), {}, docBlock.used);
    return perspective ? childScope(docScope, flat(perspective.raw), { category: cat, perspective: perspective.name }, perspective.used) : { ...docScope, category: cat };
  };
  const target = (): DocBlock => item ?? perspective ?? docBlock;
  const append = (block: DocBlock, f: CaseField, value: string) => {
    if (!value) return;
    const list = block.raw[f] ?? [];
    list.push(value);
    block.raw[f] = list;
  };
  const closeItem = () => {
    if (!item) return;
    // A heading that only looks like a test ID (no field under it) is not an item.
    if (!Object.keys(item.raw).some((k) => !["id", "title", "notes"].includes(k))) {
      result.warnings.push(`line ${item.line}: "${item.raw.id?.[0]}" has no test fields under it - not read as a test item`);
      item = null;
      field = null;
      return;
    }
    if (finishCase(flat(item.raw), scopeFor(item.category), name, item.line, `line ${item.line}`, seen, result) && perspective) perspective.count++;
    item = null;
    field = null;
  };
  const closePerspective = () => {
    if (!perspective) return;
    if (perspective.count === 0) result.warnings.push(`line ${perspective.line}: perspective "${perspective.name}" has no test items`);
    for (const id of unusedDefs(flat(perspective.raw), perspective.used)) result.warnings.push(`line ${perspective.line}: condition "${id}" is not used by any test item`);
    perspective = null;
    field = null;
  };
  const openItem = (level: number, lineNo: number, id: string, title: string) => {
    item = { level, raw: { id: [id], ...(title ? { title: [title] } : {}) }, line: lineNo, category };
    field = null;
  };

  let fence = false;
  let blankBefore = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) {
      if (field) append(target(), field, line);
      continue;
    }
    if (/^\s*\|/.test(line)) {
      // A case table inside the document: read it whole, under the current scope.
      let j = i;
      while (j < lines.length && /^\s*\|/.test(lines[j])) j++;
      const sheet = parseMarkdownTables(lines.slice(i, j).join("\n"), name);
      const header = detectHeader(sheet, aliases);
      if (header) {
        closeItem();
        // parseMarkdownTables drops the |---| line, so table row r is file line i + r + 1, or + 2 past the header.
        const fileLine = (r: number) => i + (r > header.row ? r + 1 : r) + 1;
        readTable(sheet, header, (r) => `line ${fileLine(r - 1)}`, result.warnings, (raw, r) => {
          const p = perspectiveNow();
          if (finishCase(raw, scopeFor(raw.category || category), name, fileLine(r - 1), `line ${fileLine(r - 1)}`, seen, result) && p) p.count++;
        });
      } else if (field) {
        for (const row of sheet.rows) append(target(), field, row.filter(Boolean).join(" | "));
      }
      i = j - 1;
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      const level = h[1].length;
      const headingText = h[2].replace(/\*\*|__/g, "").trim();
      headingLevel = level;
      const bare = aliases.get(normalizeHeader(headingText.replace(/[:：]$/, "")));
      const label = matchLabel(headingText, aliases) ?? (bare ? { field: bare, value: "" } : null);
      const caseHead = label?.field === "id" ? { id: label.value, title: "" } : (() => {
        const m = CASE_HEADING.exec(headingText);
        return m ? { id: m[1], title: m[2].trim() } : null;
      })();
      const perspectiveName = label?.field === "perspective" ? label.value : PERSPECTIVE_HEADING.test(headingText) ? headingText : "";

      const open = openNow();
      if (label && !caseHead && label.field !== "perspective" && open && level > open.level) {
        field = label.field;
        append(open, field, label.value);
        continue;
      }
      if (open && (level <= open.level || caseHead || perspectiveName)) closeItem();
      const p = perspectiveNow();
      if (p && level <= p.level) closePerspective();
      if (caseHead?.id) {
        openItem(level, lineNo, caseHead.id, caseHead.title);
      } else if (perspectiveName) {
        closePerspective();
        perspective = { level, raw: {}, line: lineNo, name: perspectiveName, used: new Set(), count: 0 };
        field = null;
      } else if (label && label.field !== "perspective") {
        field = label.field;
        append(target(), field, label.value);
      } else {
        // A plain heading inside an item ends the current field only; the document title (level 1) is not a category.
        if (!openNow() && level > 1) category = headingText;
        field = null;
      }
      continue;
    }
    if (!line.trim()) {
      blankBefore = true;
      continue;
    }
    const afterBlank = blankBefore;
    blankBefore = false;
    const body = line.replace(LIST_MARKER, "").trim();
    const label = matchLabel(body, aliases);
    const open = openNow();
    if (label?.field === "id") {
      if (open?.raw.id?.[0] === label.value) continue;
      closeItem();
      // Opened by a line, so the next heading of any level closes it.
      openItem(7, lineNo, label.value, "");
      continue;
    }
    // In an item a perspective line is the item's own, unless the item was opened by a line and a blank line ended it.
    if (label?.field === "perspective" && (!open || (open.level === 7 && afterBlank))) {
      closeItem();
      closePerspective();
      // Opened by a line: closed by the next heading at or above the current one.
      perspective = { level: headingLevel + 0.5, raw: {}, line: lineNo, name: label.value, used: new Set(), count: 0 };
      field = null;
      continue;
    }
    if (label) {
      field = label.field;
      append(target(), field, label.value);
      continue;
    }
    if (field) append(target(), field, LIST_MARKER.test(line) ? line.trim() : body);
    else if (open) append(open, "notes", body);
  }
  closeItem();
  closePerspective();
  for (const id of unusedDefs(flat(docBlock.raw), docBlock.used)) result.warnings.push(`condition "${id}" is not used by any test item`);
  return result;
}

export function renderChecklist(file: CaseFile): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, "<br>");
  const lines = [
    "# Acceptance cases (generated - do not edit)",
    "",
    `Cases: ${file.cases.length} / sha256: \`${file.casesSha256.slice(0, 16)}\` / sources: ${file.sources.map((s) => `\`${s.file}\``).join(", ")}`,
    "",
    "| ID | Category | Perspective | Title | Conditions | Steps | Expected UI | Expected CSS | Expected API | Requirements | ui-ids |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const c of file.cases) {
    lines.push(
      `| ${cell(c.id)} | ${cell(c.category)} | ${cell(c.perspective ?? "")} | ${cell(c.title)} | ${c.conditions?.length ?? 0} | ${c.steps.length} | ${c.expectedUi.length} | ${c.expectedCss.length} | ${c.expectedApi.length} | ${cell((c.requirements ?? []).join(", "))} | ${c.uiRefs.join(", ")} |`,
    );
  }
  if (file.warnings.length) lines.push("", "## Warnings", "", ...file.warnings.map((w) => `- ${w}`));
  return `${lines.join("\n")}\n`;
}
