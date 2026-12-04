// angular-device-check.ts — the `aidlc angular-device-check` command (angular plugin).
//
//   aidlc angular-device-check <device-model.yaml> [--bindings <frontend-components.md|bindings.yaml>]...
//                              [--cases <angular-acceptance-cases.json>] [--record <intent record dir>]
//                              [--matrix <out.md>] [--json]
//
// Checks the people-written device model (device states, commands, safety rules,
// error table, timing) against itself, the OpenAPI contract it names, the UI
// Bindings tables and the converted acceptance cases. `--record` takes every
// Unit's `## UI Bindings` table and `construction/build-and-test/
// angular-acceptance-cases.json` from an intent's record. Exit 0 with no errors,
// 1 with errors, 2 on bad usage.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { extractBindingsYaml, parseYaml } from "./angular-bindings-lib.ts";
import { type BindingsTable, type CasesFile, checkDevice, renderDeviceMatrix } from "./angular-device-lib.ts";

const USAGE =
  "usage: aidlc angular-device-check <device-model.yaml> [--bindings <frontend-components.md|bindings.yaml>]... [--cases <angular-acceptance-cases.json>] [--record <dir>] [--matrix <out.md>] [--json]\n";

function readTable(path: string, projectDir: string): BindingsTable | string {
  let text: string;
  try {
    text = readFileSync(path, "utf-8");
  } catch {
    return `${relative(projectDir, path)}: not found`;
  }
  const yaml = path.endsWith(".md") ? extractBindingsYaml(text) : text;
  if (!yaml) return `${relative(projectDir, path)}: no \`## UI Bindings\` yaml block`;
  try {
    return { file: relative(projectDir, path).split("\\").join("/"), raw: parseYaml(yaml) };
  } catch (e) {
    return `${relative(projectDir, path)}: the UI Bindings yaml does not parse: ${e instanceof Error ? e.message : String(e)}`;
  }
}

export function main(argv: string[]): number {
  const tables: string[] = [];
  let model: string | undefined;
  let cases: string | undefined;
  let record: string | undefined;
  let matrix: string | undefined;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--bindings") tables.push(argv[++i] ?? "");
    else if (a === "--cases") cases = argv[++i] ?? "";
    else if (a === "--record") record = argv[++i] ?? "";
    else if (a === "--matrix") matrix = argv[++i] ?? "";
    else if (a === "--json") json = true;
    else if (a.startsWith("--")) {
      process.stderr.write(`unknown flag ${a}\n${USAGE}`);
      return 2;
    } else if (!model) model = a;
    else {
      process.stderr.write(`one device model at a time (got ${model} and ${a})\n${USAGE}`);
      return 2;
    }
  }
  if (!model || tables.some((t) => !t) || cases === "" || record === "" || matrix === "") {
    process.stderr.write(USAGE);
    return 2;
  }
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const modelPath = resolve(projectDir, model);
  let raw: unknown;
  try {
    raw = parseYaml(readFileSync(modelPath, "utf-8"));
  } catch (e) {
    process.stdout.write(`${model}: ${existsSync(modelPath) ? `does not parse: ${e instanceof Error ? e.message : String(e)}` : "not found"}\n`);
    return 1;
  }

  const paths = tables.map((t) => resolve(projectDir, t));
  const problems: string[] = [];
  let casesPath = cases ? resolve(projectDir, cases) : undefined;
  if (record) {
    const rec = resolve(projectDir, record);
    const construction = resolve(rec, "construction");
    for (const unit of existsSync(construction) ? readdirSync(construction).sort() : []) {
      const f = resolve(construction, unit, "functional-design", "frontend-components.md");
      if (existsSync(f) && !paths.includes(f)) paths.push(f);
    }
    const c = resolve(construction, "build-and-test", "angular-acceptance-cases.json");
    if (!casesPath && existsSync(c)) casesPath = c;
    if (!existsSync(construction)) problems.push(`${record}: no construction/ folder; is this the intent record?`);
    else if (paths.length === tables.length && !casesPath) problems.push(`${record}: found no functional-design/frontend-components.md and no build-and-test/angular-acceptance-cases.json`);
  }
  const bindings: BindingsTable[] = [];
  for (const p of paths) {
    const t = readTable(p, projectDir);
    if (typeof t === "string") problems.push(t);
    else bindings.push(t);
  }
  let caseFile: CasesFile | null = null;
  if (casesPath) {
    try {
      caseFile = JSON.parse(readFileSync(casesPath, "utf-8")) as CasesFile;
    } catch {
      problems.push(`${relative(projectDir, casesPath)}: not found or not JSON (run aidlc angular-cases first)`);
    }
  }

  const out = checkDevice({ model: raw, projectDir, modelFile: modelPath, bindings, cases: caseFile });
  for (const p of problems) out.result.findings.push({ level: "error", where: "input", message: p });
  out.result.findings_count = out.result.findings.length;
  out.result.pass = out.result.findings.length === 0;
  if (json) process.stdout.write(`${JSON.stringify(out.result, null, 2)}\n`);
  else {
    for (const f of [...out.result.findings, ...out.result.warnings]) process.stdout.write(`${f.level.toUpperCase()} ${f.where}: ${f.message}\n`);
    process.stdout.write(`Checked: ${out.result.checked.join(", ") || "-"}\n`);
    if (out.result.not_checked.length) process.stdout.write(`Not checked: ${out.result.not_checked.join("; ")}\n`);
    process.stdout.write(`${out.result.findings.length} error(s), ${out.result.warnings.length} warning(s)\n`);
  }
  if (matrix && out.model) {
    const at = resolve(projectDir, matrix);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, `${renderDeviceMatrix(out)}\n`);
  }
  return out.result.pass ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
