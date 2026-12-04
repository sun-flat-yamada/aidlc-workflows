// angular-binding-tests.ts — the `aidlc angular-binding-tests` command (angular plugin).
//
//   aidlc angular-binding-tests <bindings.yaml|frontend-components.md>... [--model <device-model.yaml>]
//                               [--cases <angular-acceptance-cases.json>] [--specs <dir|file>]... [--out <dir>] [--json]
//
// Writes the test perspectives the binding tables promise (`BT-<ui-id>-<aspect>`:
// pressing sends, disabled in each device state the model forbids, interlocks,
// stale data, in-flight lockout, confirm and cancel, error kinds, displays, the
// emergency stop) to <out>/binding-tests.md and .json, and checks them against
// the acceptance cases and the specs whose titles carry the ids. With --specs, a
// perspective behind a safety rule that no case and no spec covers is an error.
// Exit 0 with no errors, 1 with errors, 2 on bad usage.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { type CaseLike, coverageFindings, generatePerspectives, matchCases, matchSpecs, renderPerspectives, specFiles } from "./angular-binding-tests-lib.ts";
import { type Finding, loadBindings, type Operation, operationsOf, parseYaml } from "./angular-bindings-lib.ts";
import { checkDevice, type DeviceModel } from "./angular-device-lib.ts";

const USAGE =
  "usage: aidlc angular-binding-tests <bindings.yaml|frontend-components.md>... [--model <device-model.yaml>] [--cases <angular-acceptance-cases.json>] [--specs <dir|file>]... [--out <dir>] [--json]\n";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function main(argv: string[]): number {
  const files: string[] = [];
  const specs: string[] = [];
  let modelArg: string | undefined;
  let casesArg: string | undefined;
  let outDir: string | undefined;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--model") modelArg = argv[++i] ?? "";
    else if (a === "--cases") casesArg = argv[++i] ?? "";
    else if (a === "--specs") specs.push(argv[++i] ?? "");
    else if (a === "--out") outDir = argv[++i] ?? "";
    else if (a === "--json") json = true;
    else if (a.startsWith("--")) {
      process.stderr.write(`unknown flag ${a}\n${USAGE}`);
      return 2;
    } else files.push(a);
  }
  if (files.length === 0 || modelArg === "" || casesArg === "" || outDir === "" || specs.some((s) => !s)) {
    process.stderr.write(USAGE);
    return 2;
  }
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const problems: Finding[] = [];
  const problem = (where: string, message: string) => problems.push({ level: "error", where, message });

  const tables: { file: string; raw: unknown }[] = [];
  for (const f of files) {
    const t = loadBindings(resolve(projectDir, f), projectDir);
    if (t === null) problem(f, "no `## UI Bindings` yaml block");
    else if (typeof t === "string") problem(f, t);
    else if (!tables.some((x) => x.file === t.file)) tables.push({ file: t.file, raw: t.raw });
  }

  const operations = new Map<string, Operation>();
  const readSpec = (spec: string) => {
    const file = isAbsolute(spec) ? spec : join(projectDir, spec);
    if (!existsSync(file)) return problem("apiSpecs", `${spec} not found`);
    try {
      const text = readFileSync(file, "utf-8");
      for (const op of operationsOf(file.endsWith(".json") ? JSON.parse(text) : parseYaml(text), spec)) operations.set(op.operationId, op);
    } catch (e) {
      problem("apiSpecs", `${spec} does not parse: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const specsRead = new Set<string>();
  for (const t of tables)
    for (const s of isObj(t.raw) && Array.isArray(t.raw.apiSpecs) ? t.raw.apiSpecs : [])
      if (typeof s === "string" && !specsRead.has(s)) {
        specsRead.add(s);
        readSpec(s);
      }

  let model: DeviceModel | null = null;
  if (modelArg) {
    const modelFile = resolve(projectDir, modelArg);
    try {
      const out = checkDevice({ model: parseYaml(readFileSync(modelFile, "utf-8")), projectDir, modelFile, bindings: [], cases: null });
      model = out.model;
      for (const [id, op] of out.operations) if (!operations.has(id)) operations.set(id, op);
      if (!model) problem(modelArg, "the device model has errors; run aidlc angular-device-check first");
      else if (out.result.findings.length) problem(modelArg, `the device model has ${out.result.findings.length} error(s); run aidlc angular-device-check first`);
    } catch (e) {
      problem(modelArg, existsSync(modelFile) ? `does not parse: ${e instanceof Error ? e.message : String(e)}` : "not found");
    }
  }

  const perspectives = generatePerspectives({ tables, model, operations });
  let cases: CaseLike[] | null = null;
  if (casesArg) {
    try {
      const raw = JSON.parse(readFileSync(resolve(projectDir, casesArg), "utf-8"));
      cases = isObj(raw) && Array.isArray(raw.cases) ? (raw.cases as CaseLike[]) : [];
      matchCases(perspectives, cases, model, operations, tables);
    } catch {
      problem(casesArg, "not found or not JSON (run aidlc angular-cases first)");
    }
  }
  const specPaths = specs.map((s) => resolve(projectDir, s));
  for (const [i, p] of specPaths.entries()) if (!existsSync(p)) problem(specs[i], "not found");
  const unknown = specs.length ? matchSpecs(perspectives, specFiles(specPaths), projectDir) : [];
  const opts = { cases: cases !== null, specs: specs.length > 0 };
  const coverage = coverageFindings(perspectives, opts, unknown);
  const findings = [...problems, ...coverage.filter((f) => f.level === "error")];
  const warnings = coverage.filter((f) => f.level === "warning");

  if (outDir) {
    const dir = resolve(projectDir, outDir);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "binding-tests.md"), `${renderPerspectives(perspectives, opts)}\n`);
    writeFileSync(join(dir, "binding-tests.json"), `${JSON.stringify({ schemaVersion: 1, perspectives }, null, 2)}\n`);
  }
  if (json) process.stdout.write(`${JSON.stringify({ pass: findings.length === 0, findings, warnings, perspectives }, null, 2)}\n`);
  else {
    for (const f of [...findings, ...warnings]) process.stdout.write(`${f.level.toUpperCase()} ${f.where}: ${f.message}\n`);
    const safety = perspectives.filter((p) => p.safety.length).length;
    const covered = perspectives.filter((p) => p.cases.length || p.specs.length).length;
    process.stdout.write(`${perspectives.length} perspective(s) (${safety} behind a safety rule)${opts.cases || opts.specs ? `, ${covered} covered` : ""}\n`);
    process.stdout.write(`${findings.length} error(s), ${warnings.length} warning(s)\n`);
  }
  return findings.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
