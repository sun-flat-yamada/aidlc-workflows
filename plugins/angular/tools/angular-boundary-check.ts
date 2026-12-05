// angular-boundary-check.ts — the `aidlc angular-boundary-check` command (angular plugin).
//
//   aidlc angular-boundary-check [--base <ref>] [--from <project.md|plan.md>]... [--json]
//
// Reads the Reuse / Append-only lists the person approved (the space's
// project.md by default, or the files given with --from, such as the plan with
// its Change Impact Map) and the change since <ref> (default HEAD: what is not
// committed yet), and reports a Reuse file that changed, an Append-only file that
// lost lines and a changed dependency manifest. It changes nothing.
// Exit 0 with no error, 1 with errors, 2 on bad usage.
import { resolve } from "node:path";
import { checkBoundaries, diffNumstat, readBoundaries, spaceMemories } from "./angular-boundary-lib.ts";

export function main(argv: string[]): number {
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  let base = "HEAD";
  const from: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base") base = argv[++i] ?? "";
    else if (argv[i] === "--from") from.push(resolve(projectDir, argv[++i] ?? ""));
    else if (argv[i] !== "--json") {
      process.stderr.write("usage: aidlc angular-boundary-check [--base <ref>] [--from <project.md|plan.md>]... [--json]\n");
      return 2;
    }
  }
  const files = from.length ? from : spaceMemories(projectDir);
  if (!base || files.length === 0) {
    process.stderr.write("No boundary list: give --from <file> (project.md, or the plan with its Change Impact Map), or run in a project with aidlc/spaces/<space>/memory/project.md.\n");
    return 2;
  }
  let boundaries: ReturnType<typeof readBoundaries>;
  try {
    boundaries = readBoundaries(files);
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
    return 2;
  }
  const changes = diffNumstat(projectDir, base);
  if (typeof changes === "string") {
    process.stderr.write(`git diff ${base}: ${changes}\n`);
    return 2;
  }
  const result = checkBoundaries(boundaries, changes);
  if (argv.includes("--json")) process.stdout.write(`${JSON.stringify({ base, from: files, ...boundaries, ...result }, null, 2)}\n`);
  else {
    for (const f of [...result.findings, ...result.warnings]) process.stdout.write(`${f.level.toUpperCase()} ${f.file}: ${f.message}\n`);
    process.stdout.write(`Reuse: ${boundaries.reuse.join(", ") || "-"}\nAppend-only: ${boundaries.appendOnly.join(", ") || "-"}\n`);
    process.stdout.write(`${result.checked} changed file(s) since ${base}: ${result.findings.length} error(s), ${result.warnings.length} warning(s)\n`);
  }
  return result.pass ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
