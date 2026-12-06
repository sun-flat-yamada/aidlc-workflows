// aidlc-sensor-angular-acceptance-gate.ts — ADVISORY acceptance gate (angular plugin).
//
// Fires at the Build and Test gate on build-and-test-summary.md and reads the
// sibling angular-acceptance-results.json, which the plugin's Build and Test
// contribution writes. The human-written acceptance cases are the final gate:
// every case needs a passing test titled "[<case id>] ...", nothing skipped,
// nothing unknown, and the case file unchanged during the run. When the results
// file names the run's Playwright JSON report (`report`), the test statuses come
// from that report instead of the agent's own list, and each case's expected UI
// texts, CSS values and API requests must each have left an `aidlc-verified`
// annotation (`<case>:ui:<i>`, `:css:<i>`, `:api:<i>`) during the run: a test
// that asserts nothing, or swallows a failed assertion, leaves none.
// Self-contained: a plugin tool must not import a core tool.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import { allRecordUiIds } from "./angular-bindings-lib.ts";

const TRIGGER_FILE = "build-and-test-summary.md";
const RESULTS_FILE = "angular-acceptance-results.json";
// Written by `aidlc angular-cases`; when present, the case list and the hashes
// come from it and are recomputed here instead of trusted from the results file.
const CASES_FILE = "angular-acceptance-cases.json";

export interface Finding {
  case?: string;
  message: string;
}

export interface Result {
  pass: boolean;
  findings_count: number;
  cases: number;
  passed: number;
  findings: Finding[];
}

interface TestRow {
  title?: unknown;
  status?: unknown;
}

interface ResultsFile {
  source?: unknown;
  report?: unknown;
  cases?: unknown;
  tests?: unknown;
  min_pass_rate?: unknown;
  cases_sha256_before?: unknown;
  cases_sha256_after?: unknown;
}

const CASE_TITLE = /^\s*\[([^\]]+)\]/;

function parseFlags(argv: string[]): { stage?: string; outputPath?: string } {
  const out: { stage?: string; outputPath?: string } = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--stage") out.stage = argv[++i];
    else if (argv[i] === "--output-path") out.outputPath = argv[++i];
  }
  return out;
}

function result(findings: Finding[], cases = 0, passed = 0): Result {
  return { pass: findings.length === 0, findings_count: findings.length, cases, passed, findings };
}

export function evaluate(parsed: ResultsFile): Result {
  const findings: Finding[] = [];
  const caseIds = Array.isArray(parsed.cases)
    ? parsed.cases.filter((c): c is string => typeof c === "string" && c.trim().length > 0).map((c) => c.trim())
    : [];
  if (!Array.isArray(parsed.cases)) findings.push({ message: "`cases` must list the acceptance case ids" });
  if (parsed.source === "none" && caseIds.length === 0) return result(findings);
  if (caseIds.length === 0) {
    findings.push({ message: "no acceptance cases listed; write \"source\": \"none\" when the team supplied none" });
    return result(findings);
  }

  const known = new Set(caseIds);
  const tests: TestRow[] = Array.isArray(parsed.tests) ? (parsed.tests as TestRow[]) : [];
  if (!Array.isArray(parsed.tests)) findings.push({ message: "`tests` must list the end-to-end test results" });
  const byCase = new Map<string, string[]>();
  for (const row of tests) {
    const title = typeof row?.title === "string" ? row.title : "";
    const status = typeof row?.status === "string" ? row.status : "unknown";
    const match = CASE_TITLE.exec(title);
    if (!match) continue;
    const id = match[1].trim();
    if (!known.has(id)) {
      findings.push({ case: id, message: `test "${title}" names a case that is not in the acceptance cases` });
      continue;
    }
    const statuses = byCase.get(id) ?? [];
    statuses.push(status);
    byCase.set(id, statuses);
  }

  let passed = 0;
  for (const id of caseIds) {
    const statuses = byCase.get(id);
    if (!statuses || statuses.length === 0) {
      findings.push({ case: id, message: `no test titled "[${id}] ..."` });
      continue;
    }
    if (statuses.some((s) => s === "skipped")) {
      findings.push({ case: id, message: "a test for this case was skipped; skipped never counts as passed" });
      continue;
    }
    if (statuses.every((s) => s === "passed")) passed++;
    else findings.push({ case: id, message: `not every test for this case passed (${statuses.join(", ")})` });
  }

  const before = parsed.cases_sha256_before;
  const after = parsed.cases_sha256_after;
  if (typeof before === "string" && typeof after === "string" && before !== after) {
    findings.push({ message: "the acceptance case file changed during the run (cases_sha256_before differs from cases_sha256_after); expected values are not edited" });
  }

  const minPassRate = typeof parsed.min_pass_rate === "number" ? parsed.min_pass_rate : 1;
  const rate = passed / caseIds.length;
  if (rate < minPassRate && !findings.some((f) => f.case)) {
    findings.push({ message: `pass rate ${rate.toFixed(2)} is below ${minPassRate}` });
  }
  return result(findings, caseIds.length, passed);
}

interface CaseFile {
  sources?: { file?: unknown; sha256?: unknown }[];
  casesSha256?: unknown;
  cases?: { id?: unknown; uiRefs?: unknown; expectedUi?: unknown; expectedCss?: unknown; expectedApi?: unknown }[];
}

export const VERIFIED_ANNOTATION = "aidlc-verified";

export interface ReportTest {
  title: string;
  status: string;
  verified: Set<string>;
}

type Json = Record<string, unknown>;
const isJson = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The tests of a Playwright JSON report (`--reporter=json`), with the status of their last attempt and their verified annotations. */
export function readPlaywrightReport(report: unknown): ReportTest[] | null {
  if (!isJson(report) || !Array.isArray(report.suites)) return null;
  const out: ReportTest[] = [];
  const walk = (suite: unknown) => {
    if (!isJson(suite)) return;
    for (const spec of list(suite.specs)) {
      if (!isJson(spec) || typeof spec.title !== "string") continue;
      for (const t of list(spec.tests)) {
        if (!isJson(t)) continue;
        const results = list(t.results).filter(isJson);
        const last = results[results.length - 1];
        let status = typeof last?.status === "string" ? last.status : "unknown";
        if (t.status === "skipped") status = "skipped";
        else if (t.status === "flaky") status = "flaky";
        else if (status === "passed" && t.expectedStatus !== undefined && t.expectedStatus !== "passed") status = `expected to ${String(t.expectedStatus)}`;
        const verified = new Set<string>();
        for (const a of [...list(t.annotations), ...list(last?.annotations)])
          if (isJson(a) && a.type === VERIFIED_ANNOTATION && typeof a.description === "string") verified.add(a.description.trim());
        out.push({ title: spec.title, status, verified });
      }
    }
    for (const child of list(suite.suites)) walk(child);
  };
  for (const suite of report.suites) walk(suite);
  return out;
}

/** Each case's expected values that no passing test confirmed at run time. */
export function checkVerified(file: CaseFile, tests: ReportTest[]): Finding[] {
  const findings: Finding[] = [];
  for (const c of Array.isArray(file.cases) ? file.cases : []) {
    if (typeof c?.id !== "string") continue;
    const id = c.id;
    const own = tests.filter((t) => CASE_TITLE.exec(t.title)?.[1].trim() === id);
    if (own.length === 0 || !own.every((t) => t.status === "passed")) continue; // already a finding
    const seen = new Set(own.flatMap((t) => [...t.verified]));
    const missing: string[] = [];
    for (const [kind, values] of [["ui", c.expectedUi], ["css", c.expectedCss], ["api", c.expectedApi]] as const)
      list(values).forEach((_, i) => {
        if (!seen.has(`${id}:${kind}:${i}`)) missing.push(`${kind}:${i}`);
      });
    if (missing.length) {
      findings.push({
        case: id,
        message: `the test passed, but these expected values were never confirmed during the run (no ${VERIFIED_ANNOTATION} annotation): ${missing.join(", ")}; assert each one unconditionally, then annotate it`,
      });
    }
  }
  return findings;
}

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");

/** Checks the converted case file and returns its case ids, or findings when it was edited. */
export function checkCaseFile(file: CaseFile, projectDir: string, knownUiIds: Set<string> | null): { ids: string[]; findings: Finding[] } {
  const findings: Finding[] = [];
  const cases = Array.isArray(file.cases) ? file.cases : [];
  const ids = cases.map((c) => (typeof c?.id === "string" ? c.id : "")).filter(Boolean);
  if (typeof file.casesSha256 !== "string" || sha(JSON.stringify(file.cases ?? [])) !== file.casesSha256) {
    findings.push({ message: `${CASES_FILE} differs from what angular-cases wrote (cases edited after conversion); convert the case file again` });
  }
  const sources = Array.isArray(file.sources) ? file.sources : [];
  let validSources = 0;
  for (const src of sources) {
    if (typeof src?.file !== "string" || typeof src?.sha256 !== "string" || !src.file.trim() || !src.sha256.trim()) continue;
    validSources++;
    const path = isAbsolute(src.file) ? src.file : join(projectDir, src.file);
    if (!existsSync(path)) findings.push({ message: `case source ${src.file} is missing` });
    else if (sha(readFileSync(path)) !== src.sha256) findings.push({ message: `case source ${src.file} changed since it was converted; convert it again` });
  }
  if (cases.length > 0 && validSources === 0) {
    findings.push({ message: `${CASES_FILE} has no valid case sources; convert the case file again with angular-cases` });
  }
  if (knownUiIds) {
    for (const c of cases) {
      const refs = Array.isArray(c?.uiRefs) ? c.uiRefs.filter((r): r is string => typeof r === "string") : [];
      for (const ref of refs) if (!knownUiIds.has(ref)) findings.push({ case: String(c.id), message: `@${ref} is not a ui-id in any UI Bindings table` });
    }
  }
  return { ids, findings };
}

/** `<record>` for `<record>/construction/build-and-test/<file>`. */
function recordOf(outputPath: string): string | null {
  const construction = dirname(dirname(outputPath));
  return basename(construction) === "construction" ? dirname(construction) : null;
}

export function main(argv: string[]): void {
  const flags = parseFlags(argv);
  if (!flags.outputPath) {
    process.stderr.write("aidlc-sensor-angular-acceptance-gate: --output-path is required\n");
    process.exit(1);
  }
  // Only the stage summary triggers the check; every other deliverable passes through.
  if (basename(flags.outputPath) !== TRIGGER_FILE) {
    process.stdout.write(`${JSON.stringify(result([]))}\n`);
    return;
  }
  const resultsPath = join(dirname(flags.outputPath), RESULTS_FILE);
  if (!existsSync(resultsPath)) {
    process.stdout.write(`${JSON.stringify(result([{ message: `${RESULTS_FILE} is missing beside ${TRIGGER_FILE}` }]))}\n`);
    return;
  }
  let parsed: ResultsFile;
  try {
    parsed = JSON.parse(readFileSync(resultsPath, "utf-8"));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stdout.write(`${JSON.stringify(result([{ message: `${RESULTS_FILE} is not valid JSON: ${message}` }]))}\n`);
    return;
  }
  // The run's own report, when named, replaces the agent's list of tests.
  const extra: Finding[] = [];
  let reportTests: ReportTest[] | null = null;
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const hasReport = typeof parsed?.report === "string" && parsed.report.trim().length > 0;
  const selfReportedFinding: Finding = {
    message: `the test statuses come only from ${RESULTS_FILE}, which the agent writes; run the E2E tests with Playwright's JSON reporter and set "report" to its output, so the gate reads the run itself`,
  };
  if (hasReport) {
    const reportRef = (parsed.report as string).trim();
    const candidates = isAbsolute(reportRef) ? [reportRef] : [join(dirname(resultsPath), reportRef), join(projectDir, reportRef)];
    const at = candidates.find((p) => existsSync(p));
    if (!at) extra.push({ message: `the report ${reportRef} named in ${RESULTS_FILE} is missing` });
    else {
      try {
        reportTests = readPlaywrightReport(JSON.parse(readFileSync(at, "utf-8")));
        if (!reportTests) extra.push({ message: `${reportRef} is not a Playwright JSON report (no suites)` });
      } catch (err) {
        extra.push({ message: `${reportRef} is not valid JSON: ${err instanceof Error ? err.message : String(err)}` });
      }
    }
  }
  if (reportTests) parsed = { ...parsed, tests: reportTests.map((t) => ({ title: t.title, status: t.status })) };
  const casesPath = join(dirname(flags.outputPath), CASES_FILE);
  if (!existsSync(casesPath)) {
    if (!hasReport && parsed?.source !== "none") extra.push(selfReportedFinding);
    const verdict = evaluate(parsed ?? {});
    const findings = [...extra, ...verdict.findings];
    process.stdout.write(`${JSON.stringify(result(findings, verdict.cases, verdict.passed))}\n`);
    return;
  }
  let caseFile: CaseFile;
  try {
    caseFile = JSON.parse(readFileSync(casesPath, "utf-8"));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stdout.write(`${JSON.stringify(result([{ message: `${CASES_FILE} is not valid JSON: ${message}` }]))}\n`);
    return;
  }
  const record = recordOf(flags.outputPath);
  const tables = record ? allRecordUiIds(record, projectDir) : { ids: new Set<string>(), tables: 0 };
  const checked = checkCaseFile(caseFile ?? {}, projectDir, tables.tables > 0 ? tables.ids : null);
  if (checked.ids.length > 0 && parsed?.source === "none") {
    extra.push({ message: `${CASES_FILE} lists ${checked.ids.length} acceptance case(s), so "source": "none" cannot be used` });
  }
  if (!hasReport && (checked.ids.length > 0 || parsed?.source !== "none")) extra.push(selfReportedFinding);
  const verdict = evaluate({ ...(parsed ?? {}), cases: checked.ids, source: checked.ids.length > 0 ? CASES_FILE : (parsed?.source ?? CASES_FILE) });
  const findings = [...extra, ...checked.findings, ...verdict.findings, ...(reportTests ? checkVerified(caseFile ?? {}, reportTests) : [])];
  process.stdout.write(`${JSON.stringify(result(findings, verdict.cases, verdict.passed))}\n`);
}

if (import.meta.main) main(process.argv.slice(2));
