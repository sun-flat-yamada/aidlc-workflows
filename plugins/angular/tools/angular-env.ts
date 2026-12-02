// angular-env.ts — the `aidlc angular-env` command (angular plugin).
//
// Says what the project's Angular version allows, read from its own files:
// the Angular, TypeScript and Node.js versions (and whether the Node on PATH
// fits), the unit-test, E2E and lint runners angular.json wires, the build /
// lint / unit-test-with-coverage commands, and which Angular APIs to write
// with. Changes nothing.
//
//   aidlc angular-env          readable summary
//   aidlc angular-env --json   the same as JSON (for a stage record)
import { inspect, renderEnv } from "./angular-env-lib.ts";

export function main(argv: string[]): number {
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const env = inspect(projectDir);
  if (argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify(env, null, 2)}\n`);
    return 0;
  }
  if (!env.angularWorkspace && env.angular.major === null) {
    process.stdout.write("No angular.json and no @angular/core in package.json here; this is not an Angular workspace.\n");
    return 1;
  }
  process.stdout.write(renderEnv(env));
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
