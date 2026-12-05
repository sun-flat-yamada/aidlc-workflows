// aidlc-sensor-angular-test-integrity.ts — ADVISORY test-weakening check (angular plugin).
//
// Fires at the gate. Acts once per gate on the stage's summary deliverable and
// scans the project's spec files for lines that switch a test off or force it to
// pass, and for assertions that cannot fail: one inside a try whose catch does
// not rethrow, one followed by .catch(, code behind if (false), a return before
// the assertions, and a test with no assertion at all. The structure is read by
// a small scanner over the source with comments and strings blanked, not a
// TypeScript parser: the plugin carries no dependency. Self-contained: a plugin
// tool ships in its own delta and must not import a core tool.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";

const TRIGGER_FILES = new Set(["code-summary.md", "build-and-test-summary.md"]);
const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "coverage",
  ".angular",
  ".git",
  "aidlc",
  "aidlc-docs",
  "test-results",
  "playwright-report",
  ".nx",
]);
const SPEC_FILE = /\.(spec|test)\.[cm]?[jt]sx?$/;
const ALLOW_MARKER = "angular-test-integrity: allow";
const MAX_FILES = 5000;

const RULES: { pattern: RegExp; message: string }[] = [
  { pattern: /\b(?:describe|it|test|context|suite)\s*\.\s*skip\s*\(/, message: "test switched off with .skip" },
  { pattern: /\b(?:describe|it|test|context|suite)\s*\.\s*only\s*\(/, message: "test focused with .only (the rest of the suite does not run)" },
  { pattern: /\btest\s*\.\s*fixme\s*\(/, message: "test switched off with test.fixme" },
  { pattern: /\b(?:xit|xdescribe|xtest)\s*\(/, message: "test switched off with an x-prefixed call" },
  { pattern: /\b(?:fit|fdescribe)\s*\(/, message: "test focused with an f-prefixed call (the rest of the suite does not run)" },
  { pattern: /\bwaitForTimeout\s*\(/, message: "fixed sleep (waitForTimeout); use a web-first assertion" },
  { pattern: /\bforce\s*:\s*true\b/, message: "forced action (force: true) ignores whether the element is actionable" },
];

export interface Finding {
  file: string;
  line: number;
  message: string;
}

export interface Result {
  pass: boolean;
  findings_count: number;
  scanned_files: number;
  findings: Finding[];
}

function parseFlags(argv: string[]): { stage?: string; outputPath?: string } {
  const out: { stage?: string; outputPath?: string } = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--stage") out.stage = argv[++i];
    else if (argv[i] === "--output-path") out.outputPath = argv[++i];
  }
  return out;
}

function emit(result: Result): void {
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

function collectSpecFiles(root: string, out: string[]): void {
  if (out.length >= MAX_FILES) return;
  let entries: string[];
  try {
    entries = readdirSync(root);
  } catch {
    return;
  }
  for (const name of entries.sort()) {
    if (out.length >= MAX_FILES) return;
    // Harness folders (.claude, .kiro, .codex, ...) hold AI-DLC itself, not the project's tests.
    if (SKIP_DIRS.has(name) || (name.startsWith(".") && name !== "." && name !== "..")) continue;
    const path = join(root, name);
    let isDir = false;
    try {
      isDir = statSync(path).isDirectory();
    } catch {
      continue;
    }
    if (isDir) collectSpecFiles(path, out);
    else if (SPEC_FILE.test(name)) out.push(path);
  }
}

// The marker the agent can write no longer silences a finding: the line is still
// reported, and the person decides at the gate whether to keep it.
const allowNote = (line: string) => (line.includes(ALLOW_MARKER) ? ` (marked "${ALLOW_MARKER}": a marker does not clear it; the person decides at the gate)` : "");

/** The source with comments and string contents blanked, newlines kept, so braces and keywords can be counted. */
export function blankNonCode(text: string): string {
  let out = "";
  let i = 0;
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      const end = text.indexOf("\n", i);
      const stop = end < 0 ? text.length : end;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (c === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        if (text[j] === "\\") j++;
        else if (c !== "`" && text[j] === "\n") break;
        j++;
      }
      out += c + blank(text.slice(i + 1, j)) + (j < text.length ? c : "");
      i = j + 1;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** Index of the brace that closes the one at `open`, or -1. */
function closing(code: string, open: number): number {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === "{") depth++;
    else if (code[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

const ASSERTION = /\b(?:expect|assert|verify|should)\w*\s*[.(]/i;
const lineAt = (code: string, index: number) => code.slice(0, index).split("\n").length;

/** Assertions that cannot fail, found in the blanked source. */
export function structuralFindings(text: string): { line: number; message: string }[] {
  const code = blankNonCode(text);
  const out: { line: number; message: string }[] = [];
  // try { expect } catch { no throw }: the failure is swallowed.
  for (const m of code.matchAll(/\btry\s*\{/g)) {
    const open = (m.index ?? 0) + m[0].length - 1;
    const end = closing(code, open);
    if (end < 0) continue;
    const after = /^\s*catch\s*(?:\([^)]*\))?\s*\{/.exec(code.slice(end + 1));
    if (!after) continue;
    const catchOpen = end + 1 + after[0].length - 1;
    const catchEnd = closing(code, catchOpen);
    const handler = code.slice(catchOpen, catchEnd < 0 ? code.length : catchEnd);
    if (ASSERTION.test(code.slice(open, end)) && !/\bthrow\b/.test(handler)) {
      out.push({ line: lineAt(code, m.index ?? 0), message: "assertion inside a try whose catch does not rethrow: its failure is swallowed" });
    }
  }
  // expect(...)....catch(: the rejected assertion is handled away.
  for (const statement of code.matchAll(/[^;{}]+/g)) {
    const s = statement[0];
    if (/\bexpect\w*\s*\(/.test(s) && /\.\s*catch\s*\(/.test(s)) out.push({ line: lineAt(code, (statement.index ?? 0) + s.search(/\S/)), message: "assertion followed by .catch(: its failure is swallowed" });
  }
  // if (false) / if (0): the guarded code never runs.
  for (const m of code.matchAll(/\bif\s*\(\s*(?:false|0|null|undefined|!\s*true|!\s*1)\s*\)/g)) {
    out.push({ line: lineAt(code, m.index ?? 0), message: `code behind ${m[0].replace(/\s+/g, " ")} never runs` });
  }
  // Each test body: no assertion at all, or a return before the assertions.
  for (const m of code.matchAll(/\b(?:it|test)\s*\(/g)) {
    const start = m.index ?? 0;
    if (start > 0 && /[.\w$]/.test(code[start - 1])) continue; // test.describe(, foo.it(
    const arrow = /^[^;]*?(?:=>|function\s*\w*\s*\([^)]*\))\s*\{/.exec(code.slice(start + m[0].length));
    if (!arrow) continue;
    const open = start + m[0].length + arrow[0].length - 1;
    const end = closing(code, open);
    if (end < 0) continue;
    const body = code.slice(open + 1, end);
    if (!ASSERTION.test(body)) {
      out.push({ line: lineAt(code, start), message: "test with no assertion: it passes whatever the screen does" });
      continue;
    }
    for (const r of body.matchAll(/\breturn\b/g)) {
      const at = r.index ?? 0;
      const before = body.slice(0, at);
      const depth = (before.match(/\{/g) ?? []).length - (before.match(/\}/g) ?? []).length;
      // `return expect(...)` returns the assertion itself; only assertions after the return statement are cut off.
      const rest = body.slice(at).replace(/^[^;\n]*[;\n]?/, "");
      if (depth === 0 && ASSERTION.test(rest)) {
        out.push({ line: lineAt(code, open + 1 + at), message: "return before the assertions: the ones after it never run" });
        break;
      }
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

export function scanProject(projectDir: string): Result {
  const files: string[] = [];
  collectSpecFiles(projectDir, files);
  const rel = (file: string) => relative(projectDir, file).split("\\").join("/");
  const findings: Finding[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(file, "utf-8");
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
      for (const rule of RULES) {
        if (rule.pattern.test(line)) findings.push({ file: rel(file), line: index + 1, message: rule.message + allowNote(line) });
      }
    });
    for (const f of structuralFindings(text)) findings.push({ file: rel(file), line: f.line, message: f.message + allowNote(lines[f.line - 1] ?? "") });
  }
  return { pass: findings.length === 0, findings_count: findings.length, scanned_files: files.length, findings };
}

export function main(argv: string[]): void {
  const flags = parseFlags(argv);
  if (!flags.outputPath) {
    process.stderr.write("aidlc-sensor-angular-test-integrity: --output-path is required\n");
    process.exit(1);
  }
  // Every gate deliverable fires this sensor; only the summary triggers the scan,
  // so the project is scanned once per gate and other deliverables pass through.
  if (!TRIGGER_FILES.has(basename(flags.outputPath))) {
    emit({ pass: true, findings_count: 0, scanned_files: 0, findings: [] });
    return;
  }
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  if (!existsSync(projectDir)) {
    emit({ pass: true, findings_count: 0, scanned_files: 0, findings: [] });
    return;
  }
  emit(scanProject(projectDir));
}

if (import.meta.main) main(process.argv.slice(2));
