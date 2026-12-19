// angular-doctor.ts — the angular plugin's /aidlc --doctor checks. Read-only.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { inspect } from "./angular-env-lib.ts";
import {
  BRIDGE_SCRIPT,
  configTarget,
  configuredState,
  currentEntry,
  harnessNameOf,
  isAngularWorkspace,
  isBridgeEntry,
  localCliVersion,
  serverEntry,
  supportsMcp,
} from "./angular-mcp-config.ts";

const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
const harnessDir = process.env.AIDLC_HARNESS_DIR ?? ".claude";
const harnessRoot = join(projectDir, harnessDir);
const entry = harnessDir === ".codex" ? "$aidlc" : "/aidlc";
const syncFix = `Run \`${entry} plugin sync\` (or re-run the plugin's \`hooks/compose.ts\`).`;

type Check = { pass: boolean; label: string; fix: string; severity: "error" | "advisory" };

function installed(relativePath: string): Check {
  return { pass: existsSync(join(harnessRoot, relativePath)), label: `${relativePath} installed`, fix: syncFix, severity: "error" };
}

const checks: Check[] = [
  installed("sensors/aidlc-angular-test-integrity.md"),
  installed("sensors/aidlc-angular-acceptance-gate.md"),
  installed("sensors/aidlc-angular-ui-bindings.md"),
  installed("tools/aidlc-sensor-angular-test-integrity.ts"),
  installed("tools/aidlc-sensor-angular-acceptance-gate.ts"),
  installed("tools/aidlc-sensor-angular-ui-bindings.ts"),
];

const target = configTarget(harnessDir, harnessNameOf(projectDir, harnessDir));
if (isAngularWorkspace(projectDir) && target) {
  checks.push({
    pass: configuredState(projectDir, target, serverEntry()) !== "absent",
    label: "Angular CLI MCP server configured",
    fix: `Run \`${entry} angular-mcp\` to add it (local, read-only, offline; with \`--bridge\` when the project's Angular CLI is older than 20.2), or ignore this if you do not want it.`,
    severity: "advisory",
  });
  const current = currentEntry(projectDir, target).entry;
  if (isBridgeEntry(current)) {
    checks.push(installed(`tools/${BRIDGE_SCRIPT}`));
    const version = localCliVersion(projectDir);
    checks.push({
      pass: !(version && supportsMcp(version)),
      label: "Angular CLI MCP server runs the project's own CLI when it can",
      fix: `The project's Angular CLI ${version} now has \`ng mcp\`: run \`${entry} angular-mcp\` to switch from the bridge to it (nothing downloaded, and a guide for the installed Angular).`,
      severity: "advisory",
    });
  }
}

if (isAngularWorkspace(projectDir)) {
  const env = inspect(projectDir);
  if (env.node.onPathFits !== null) {
    checks.push({
      pass: env.node.onPathFits,
      label: `Node.js on PATH fits Angular ${env.angular.major} (${env.node.required})`,
      fix: `Switch to Node ${env.node.recommended ?? "in that range"} (for example \`nvm use\`) before the project's npm and ng commands; \`${entry} angular-env\` shows the details.`,
      severity: "advisory",
    });
  }
}

process.stdout.write(`${JSON.stringify({ checks })}\n`);
