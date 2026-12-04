// angular-bindings-check.ts — the `aidlc angular-bindings-check` command (angular plugin).
//
//   aidlc angular-bindings-check <bindings.yaml|frontend-components.md>... [--coverage] [--review <out.md>]
//                                [--matrix <out.md>] [--json]
//
// Runs the same UI Bindings check the gate runs on each table and prints what it
// found, what it checked and what it could not check. A frontend-components.md
// whose `## UI Bindings` block says `bindingsFile: <path>` is read through that
// file. `--coverage` checks the tables together, as CI does: an operation of the
// contract that no table calls (and no table lists under `unbound:`, and the
// contract does not mark `x-ui-binding: shared`) is an error. `--review` writes
// the open `x-review` marks as a table people answer in. Exit 0 with no errors,
// 1 with errors, 2 on bad usage.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { type CheckResult, checkBindings, type Finding, loadBindings, type Operation, recordDirOf, renderMatrix } from "./angular-bindings-lib.ts";
import { type ReviewMark, renderReview, reviewMarks } from "./angular-openapi-lib.ts";

const USAGE = "usage: aidlc angular-bindings-check <bindings.yaml|frontend-components.md>... [--coverage] [--review <out.md>] [--matrix <out.md>] [--json]\n";

export function main(argv: string[]): number {
  const files: string[] = [];
  let matrix: string | undefined;
  let review: string | undefined;
  let coverage = false;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--matrix") matrix = argv[++i] ?? "";
    else if (a === "--review") review = argv[++i] ?? "";
    else if (a === "--coverage") coverage = true;
    else if (a === "--json") json = true;
    else if (a.startsWith("--")) {
      process.stderr.write(`unknown flag ${a}\n${USAGE}`);
      return 2;
    } else files.push(a);
  }
  if (files.length === 0 || matrix === "" || review === "") {
    process.stderr.write(USAGE);
    return 2;
  }
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const rel = (p: string) => relative(projectDir, p).split("\\").join("/") || p;
  const findings: Finding[] = [];
  const warnings: Finding[] = [];
  const checked = new Set<string>();
  const notChecked = new Set<string>();
  const matrices: string[] = [];
  const marks: ReviewMark[] = [];
  const operations = new Map<string, Operation>();
  const used = new Set<string>();
  const unbound = new Set<string>();
  const seen = new Set<string>();
  for (const f of files) {
    const path = resolve(projectDir, f);
    const t = loadBindings(path, projectDir);
    if (t === null) {
      findings.push({ level: "error", where: f, message: "no `## UI Bindings` yaml block" });
      continue;
    }
    if (typeof t === "string") {
      findings.push({ level: "error", where: f, message: t });
      continue;
    }
    if (seen.has(t.file)) continue;
    seen.add(t.file);
    const label = files.length > 1 || t.via ? `${rel(t.file)}: ` : "";
    const out = checkBindings(t.raw, { projectDir, bindingsFile: t.file, recordDir: recordDirOf(t.via ?? t.file), coverage });
    for (const x of out.result.findings) findings.push({ ...x, where: x.where.startsWith(rel(t.file)) ? x.where : `${label}${x.where}` });
    for (const x of out.result.warnings) warnings.push({ ...x, where: `${label}${x.where}` });
    for (const c of out.result.checked) checked.add(c);
    for (const c of out.result.not_checked) notChecked.add(c);
    marks.push(...reviewMarks(t.raw, rel(t.file)));
    for (const [id, op] of out.operations) operations.set(id, op);
    for (const id of out.used) used.add(id);
    for (const id of Object.keys(out.bindings?.unbound ?? {})) unbound.add(id);
    if (out.bindings) matrices.push(renderMatrix(out.bindings, out.operations));
  }
  if (coverage) {
    if (operations.size === 0) notChecked.add("coverage (no contract to cover)");
    else {
      checked.add("coverage");
      for (const op of operations.values())
        if (!used.has(op.operationId) && !op.shared && !unbound.has(op.operationId))
          findings.push({
            level: "error",
            where: op.source,
            message: `operationId "${op.operationId}" (${op.method} ${op.path}) is called by no screen element; bind it, or list it under unbound: with the reason`,
          });
    }
  }
  const result: CheckResult = { pass: findings.length === 0, findings_count: findings.length, findings, warnings, checked: [...checked], not_checked: [...notChecked] };
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else {
    for (const f of [...findings, ...warnings]) process.stdout.write(`${f.level.toUpperCase()} ${f.where}: ${f.message}\n`);
    process.stdout.write(`Checked: ${result.checked.join(", ") || "-"}\n`);
    if (result.not_checked.length) process.stdout.write(`Not checked: ${result.not_checked.join("; ")}\n`);
    process.stdout.write(`${findings.length} error(s), ${warnings.length} warning(s)${marks.length ? `, ${marks.length} of them x-review` : ""}\n`);
  }
  const write = (to: string, text: string) => {
    const at = resolve(projectDir, to);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, `${text}\n`);
  };
  if (matrix && matrices.length) write(matrix, matrices.join("\n\n"));
  if (review) write(review, renderReview(marks, "UI Bindings"));
  return result.pass ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
