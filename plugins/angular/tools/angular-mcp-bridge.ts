// angular-mcp-bridge.ts — started by the MCP host (written there by
// `aidlc angular-mcp --bridge`), never by the person.
//
// Runs a pinned newer Angular CLI's `ng mcp` for a project whose own CLI has
// none (older than 20.2), over stdio, in the project directory:
//
//   bun <harness>/tools/angular-mcp-bridge.ts --cli <x.y.z> [--node <path>]
//
// Why a launcher instead of a plain `npx` entry:
// - The newer CLI hands every command to the project's installed CLI when one
//   is there; NG_DISABLE_VERSION_CHECK keeps it on itself.
// - The newer CLI needs a newer Node.js than old Angular projects run on, and
//   npm starts a package's bin with the first `node` on PATH (whichever node
//   ran npx), so the chosen node's directory goes first on the child's PATH.
//   The project's own Node.js switching (nvm, Volta, .nvmrc) stays as it is.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, realpathSync, statSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { BRIDGE_CLI, BRIDGE_NODE_RANGE, bridgeNodeFits, isExactVersion, supportsMcp } from "./angular-mcp-config.ts";

function fail(line: string): number {
  process.stderr.write(`angular-mcp-bridge: ${line}\n`);
  return 1;
}

function flagValue(argv: string[], flag: string): string | undefined {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

function real(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

// The node executable's real absolute path: resolve shims (Volta, asdf, mise)
// via process.execPath and symlinks (Homebrew, apt) via realpathSync so
// npxScript() finds npm beside the actual installation.
export function resolveNode(given: string | undefined): string | null {
  if (given) {
    if (!existsSync(given)) return null;
    const probed = spawnSync(given, ["-p", "process.execPath"], { encoding: "utf-8", timeout: 15000 });
    const execPath = probed.status === 0 ? probed.stdout.trim() : "";
    if (execPath && existsSync(execPath)) return real(execPath);
    return real(given);
  }
  const result = spawnSync("node", ["-p", "process.execPath"], { encoding: "utf-8", timeout: 15000 });
  const path = result.status === 0 ? result.stdout.trim() : "";
  return path && existsSync(path) ? real(path) : null;
}

// npm's npx entry script beside a node install: Windows keeps npm next to
// node.exe, the other platforms under ../lib.
export function npxScript(nodePath: string, platform: NodeJS.Platform = process.platform): string {
  const dir = dirname(nodePath);
  return platform === "win32"
    ? join(dir, "node_modules", "npm", "bin", "npx-cli.js")
    : join(dir, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js");
}

// A pre-installed @angular/cli entry point for air-gapped environments:
// either a directory containing node_modules/@angular/cli/bin/ng.js or the script itself.
export function localCliEntry(cliPath: string): string | null {
  if (!existsSync(cliPath)) return null;
  try {
    if (statSync(cliPath).isFile()) return cliPath;
  } catch {
    return null;
  }
  for (const rel of [join("node_modules", "@angular", "cli", "bin", "ng.js"), join("bin", "ng.js")]) {
    const candidate = join(cliPath, rel);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

// The child's environment: the chosen node first on PATH (whatever the key's
// case, as Windows spells it Path), the version check off, analytics off.
export function bridgeEnv(nodePath: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...env, NG_DISABLE_VERSION_CHECK: "true", NG_CLI_ANALYTICS: "false" };
  const keys = Object.keys(out).filter((k) => /^path$/i.test(k));
  const dir = dirname(nodePath);
  if (keys.length === 0) out.PATH = dir;
  for (const k of keys) out[k] = `${dir}${delimiter}${out[k] ?? ""}`;
  return out;
}

export function main(argv: string[]): number | Promise<number> {
  const cli = flagValue(argv, "--cli") ?? BRIDGE_CLI;
  if (!isExactVersion(cli) || !supportsMcp(cli)) return fail(`--cli ${cli} is not an exact Angular CLI version with \`ng mcp\` (20.2.0 or later).`);

  const given = flagValue(argv, "--node");
  const node = resolveNode(given);
  if (!node) {
    return fail(
      given
        ? `--node ${given} does not exist. Fix the path in the MCP settings, or run \`aidlc angular-mcp --bridge --node <path>\` again.`
        : `no \`node\` on PATH. Install Node.js ${BRIDGE_NODE_RANGE}, or give its path with \`aidlc angular-mcp --bridge --node <path>\`.`,
    );
  }
  const version = spawnSync(node, ["--version"], { encoding: "utf-8", timeout: 15000 }).stdout?.trim() ?? "";
  if (cli === BRIDGE_CLI && !bridgeNodeFits(version)) {
    return fail(
      `${node} is Node.js ${version || "(unknown)"}; Angular CLI ${cli} needs ${BRIDGE_NODE_RANGE}. ` +
        "Run `aidlc angular-mcp --bridge --node <path to such a node>` to point the server at one; the project keeps its own Node.js.",
    );
  }

  const cliPath = flagValue(argv, "--cli-path") ?? process.env.AIDLC_ANGULAR_MCP_CLI_PATH;
  let spawnArgs: string[];
  if (cliPath) {
    const ngBin = localCliEntry(cliPath);
    if (!ngBin) return fail(`--cli-path ${cliPath} has no @angular/cli entry point (expected node_modules/@angular/cli/bin/ng.js or ng.js).`);
    spawnArgs = [ngBin, "mcp", "--read-only", "--local-only"];
  } else {
    const npx = npxScript(node);
    if (!existsSync(npx)) return fail(`npm's npx is not beside ${node} (looked for ${npx}). Use a Node.js install that ships npm, or pass --cli-path <dir> for an air-gapped CLI.`);
    spawnArgs = [npx, "--yes", "--prefer-offline", "--package", `@angular/cli@${cli}`, "ng", "mcp", "--read-only", "--local-only"];
  }

  const child = spawn(node, spawnArgs, {
    stdio: "inherit",
    env: bridgeEnv(node, process.env),
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => child.kill(signal));
  return new Promise((resolve) => {
    child.on("error", (error) => resolve(fail(`could not start ${node}: ${error.message}`)));
    child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
