// angular-openapi-check.ts — the `aidlc angular-openapi-check` command (angular plugin).
//
//   aidlc angular-openapi-check <openapi.yaml|openapi.json>... [--review <out.md>] [--json]
//
// Checks OpenAPI documents on their own, before a device model or UI Bindings
// exist: operationIds, responses, error bodies, numeric ranges, servers, and the
// `x-review` marks a draft still carries (each one is an error). `--review` writes
// the open marks as a table for people to answer. Exit 0 with no errors, 1 with
// errors, 2 on bad usage.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { parseYaml } from "./angular-bindings-lib.ts";
import { checkOpenApi, type OpenApiDoc, renderReview } from "./angular-openapi-lib.ts";

const USAGE = "usage: aidlc angular-openapi-check <openapi.yaml|openapi.json>... [--review <out.md>] [--json]\n";

export function main(argv: string[]): number {
  const files: string[] = [];
  let review: string | undefined;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--review") review = argv[++i] ?? "";
    else if (a === "--json") json = true;
    else if (a.startsWith("--")) {
      process.stderr.write(`unknown flag ${a}\n${USAGE}`);
      return 2;
    } else files.push(a);
  }
  if (files.length === 0 || review === "") {
    process.stderr.write(USAGE);
    return 2;
  }
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const docs: OpenApiDoc[] = [];
  const problems: string[] = [];
  for (const f of files) {
    const path = resolve(projectDir, f);
    const name = relative(projectDir, path).split("\\").join("/");
    let text: string;
    try {
      text = readFileSync(path, "utf-8");
    } catch {
      problems.push(`${name}: not found`);
      continue;
    }
    try {
      docs.push({ file: name, doc: path.endsWith(".json") ? JSON.parse(text) : parseYaml(text) });
    } catch (e) {
      problems.push(`${name}: does not parse: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const out = checkOpenApi(docs);
  for (const p of problems) out.result.findings.push({ level: "error", where: "input", message: p });
  out.result.findings_count = out.result.findings.length;
  out.result.pass = out.result.findings.length === 0;
  if (json) process.stdout.write(`${JSON.stringify({ ...out.result, operations: out.operations, review: out.marks }, null, 2)}\n`);
  else {
    for (const f of [...out.result.findings, ...out.result.warnings]) process.stdout.write(`${f.level.toUpperCase()} ${f.where}: ${f.message}\n`);
    process.stdout.write(`Checked: ${docs.length} document(s), ${out.operations} operation(s), ${out.marks.length} open review item(s)\n`);
    process.stdout.write(`${out.result.findings.length} error(s), ${out.result.warnings.length} warning(s)\n`);
  }
  if (review) {
    const at = resolve(projectDir, review);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, `${renderReview(out.marks)}\n`);
  }
  return out.result.pass ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
