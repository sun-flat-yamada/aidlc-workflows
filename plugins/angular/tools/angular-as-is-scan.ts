// angular-as-is-scan.ts — the `aidlc angular-as-is-scan` command (angular plugin).
//
//   aidlc angular-as-is-scan [--wrapper <ClassName>]... [--out <file.md>] [--json]
//   aidlc angular-as-is-scan --check <codekb file or folder>... [--wrapper <ClassName>]...
//
// Lists what a code-only graphify graph does not see in an Angular app: routes,
// dialogs opened in code, components nothing names, and direct HTTP calls (add
// the shared API wrapper's class with --wrapper). With --check, says which of
// them the given P1 records (reverse-engineering's codekb) do not name: a
// route's component or lazy module, a dialog's component, an unreferenced
// component, the file of a direct HTTP call. Changes nothing but --out.
// Exit 0, or 1 when --check finds something unnamed; 2 on bad usage.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkMentions, renderScan, scanAngular } from "./angular-as-is-lib.ts";

function readRecords(paths: string[]): string {
  const texts: string[] = [];
  const add = (p: string) => {
    const st = statSync(p);
    if (st.isDirectory()) for (const n of readdirSync(p).sort()) add(join(p, n));
    else if (/\.(md|txt|ya?ml|json)$/i.test(p)) texts.push(readFileSync(p, "utf-8"));
  };
  for (const p of paths) add(p);
  return texts.join("\n");
}

export function main(argv: string[]): number {
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const wrappers: string[] = [];
  const check: string[] = [];
  let out: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--wrapper") wrappers.push(argv[++i] ?? "");
    else if (a === "--check") while (argv[i + 1] && !argv[i + 1].startsWith("--")) check.push(resolve(projectDir, argv[++i]));
    else if (a === "--out") out = argv[++i];
    else if (a !== "--json") {
      process.stderr.write("usage: aidlc angular-as-is-scan [--wrapper <ClassName>]... [--out <file.md>] [--json] [--check <codekb path>...]\n");
      return 2;
    }
  }
  if (argv.includes("--check") && check.length === 0) {
    process.stderr.write("--check needs the P1 record files or folders (reverse-engineering's codekb)\n");
    return 2;
  }
  const scan = scanAngular(projectDir, wrappers);
  if (out) writeFileSync(resolve(projectDir, out), renderScan(scan));
  if (check.length === 0) {
    process.stdout.write(argv.includes("--json") ? `${JSON.stringify(scan, null, 2)}\n` : renderScan(scan));
    return 0;
  }
  let records: string;
  try {
    records = readRecords(check);
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    return 2;
  }
  const result = checkMentions(scan, records);
  if (argv.includes("--json")) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else {
    for (const m of result.missing) process.stdout.write(`ERROR not in the P1 records: ${m}\n`);
    process.stdout.write(`${result.checked} item(s) checked, ${result.missing.length} not named in the P1 records\n`);
  }
  return result.pass ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
