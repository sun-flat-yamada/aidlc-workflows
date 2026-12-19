// angular-mcp-config.ts — shared by the angular-mcp command and the angular doctor
// check: where each harness keeps its project MCP configuration, and the Angular
// CLI MCP server entry this plugin writes there. Self-contained (a plugin tool
// must not import a core tool).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SERVER_NAME = "angular-cli";

// The server runs on the person's machine over stdio, from the project's own
// installed Angular CLI (`--no-install`: nothing is downloaded, and the tools
// match the project's Angular version). `--read-only` leaves builds, tests and
// the dev server to the stages' own commands; `--local-only` keeps every tool
// offline (it drops search_documentation, which calls angular.dev).
export const SERVER_ARGS = ["--no-install", "ng", "mcp", "--read-only", "--local-only"];

// The oldest CLI with `ng mcp`; the flags above were checked on 22.3.
export const MIN_CLI = [20, 2, 0] as const;

export interface ServerEntry {
  command: string;
  args: string[];
}

export function serverEntry(platform: NodeJS.Platform = process.platform): ServerEntry {
  // On Windows `npx` is a .cmd shim that hosts cannot spawn without a shell.
  return platform === "win32"
    ? { command: "cmd", args: ["/c", "npx", ...SERVER_ARGS] }
    : { command: "npx", args: [...SERVER_ARGS] };
}

// Bridge mode, for a project whose own CLI has no `ng mcp` (older than 20.2):
// the host starts angular-mcp-bridge.ts, which runs this pinned newer CLI from
// npm with NG_DISABLE_VERSION_CHECK so it does not hand over to the project's
// older CLI. Checked on an Angular 12 workspace: list_projects reads it
// correctly, while get_best_practices returns the newer CLI's bundled guide
// (version-specific guides ship only with @angular/core 21 and later).
export const BRIDGE_CLI = "22.3.0";
export const BRIDGE_SCRIPT = "angular-mcp-bridge.ts";

// The Node.js range BRIDGE_CLI's package.json `engines` asks for
// (^22.22.3 || ^24.15.0 || >=26.0.0): a minimum per major, and every major
// from BRIDGE_NODE_OPEN_FROM on.
const BRIDGE_NODE_MIN: Record<number, [number, number]> = { 22: [22, 3], 24: [15, 0] };
const BRIDGE_NODE_OPEN_FROM = 26;
export const BRIDGE_NODE_RANGE = "^22.22.3 || ^24.15.0 || >=26.0.0";

export function bridgeNodeFits(version: string): boolean {
  const [major, minor, patch] = version.replace(/^v/, "").split(/[.-]/).map((p) => Number.parseInt(p, 10));
  if (!Number.isFinite(major)) return false;
  if (major >= BRIDGE_NODE_OPEN_FROM) return true;
  const min = BRIDGE_NODE_MIN[major];
  if (!min) return false;
  const [m, p] = [minor || 0, patch || 0];
  return m > min[0] || (m === min[0] && p >= min[1]);
}

export function isExactVersion(version: string): boolean {
  return /^\d+\.\d+\.\d+$/.test(version);
}

// The harness path is relative to the project: hosts start project MCP servers
// in the project directory, which the local entry's `npx` relies on as well.
// On Windows `bun` may be a .cmd shim (an npm-installed bun), so it goes
// through cmd like the local entry's npx.
export function bridgeEntry(harnessDir: string, cli: string = BRIDGE_CLI, node?: string, platform: NodeJS.Platform = process.platform): ServerEntry {
  const args = [`${harnessDir}/tools/${BRIDGE_SCRIPT}`, "--cli", cli, ...(node ? ["--node", node] : [])];
  return platform === "win32" ? { command: "cmd", args: ["/c", "bun", ...args] } : { command: "bun", args };
}

export function isBridgeEntry(entry: { command?: unknown; args?: unknown } | null | undefined): boolean {
  if (!entry || !Array.isArray(entry.args)) return false;
  const args = entry.command === "cmd" && entry.args[0] === "/c" && entry.args[1] === "bun" ? entry.args.slice(2) : entry.command === "bun" ? entry.args : [];
  const script = args[0];
  return typeof script === "string" && script.replace(/\\/g, "/").endsWith(`/tools/${BRIDGE_SCRIPT}`);
}

// Entries this plugin writes: the local entry (either platform's form) or a bridge.
export function isPluginEntry(entry: { command?: unknown; args?: unknown } | null | undefined): boolean {
  if (!entry) return false;
  const same = (a: ServerEntry) => JSON.stringify({ command: entry.command, args: entry.args }) === JSON.stringify(a);
  return same(serverEntry("linux")) || same(serverEntry("win32")) || isBridgeEntry(entry);
}

export type ConfigKind = "json-mcpServers" | "opencode-json" | "codex-toml";

export interface ConfigTarget {
  kind: ConfigKind;
  // Relative to the project directory.
  path: string;
}

// The project-level MCP file each harness reads. Harnesses not listed get the
// entry printed for the person to add where their host reads it. Copilot and
// opencode share the `.aidlc` directory, so the harness name tells them apart;
// without a name `.aidlc` is opencode, as core's runtimeHarnessName() decides.
// Copilot CLI reads a project's `.mcp.json`, not VS Code's `.vscode/mcp.json`.
export function configTarget(harnessDir: string, harnessName?: string): ConfigTarget | null {
  switch (harnessDir) {
    case ".claude":
      return { kind: "json-mcpServers", path: ".mcp.json" };
    case ".kiro":
      return { kind: "json-mcpServers", path: join(".kiro", "settings", "mcp.json") };
    case ".cursor":
      return { kind: "json-mcpServers", path: join(".cursor", "mcp.json") };
    case ".codex":
      return { kind: "codex-toml", path: join(".codex", "config.toml") };
    case ".aidlc":
      return harnessName?.trim() === "copilot" ? { kind: "json-mcpServers", path: ".mcp.json" } : { kind: "opencode-json", path: "opencode.json" };
    default:
      return null;
  }
}

// The harness's name: the one the engine pinned, else the `name` the installed
// harness records in tools/data/harness.json (the field core reads to tell
// Copilot from opencode).
export function harnessNameOf(projectDir: string, harnessDir: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const pinned = env.AIDLC_HARNESS_NAME?.trim();
  if (pinned) return pinned;
  try {
    const name = JSON.parse(readFileSync(join(projectDir, harnessDir, "tools", "data", "harness.json"), "utf-8"))?.name;
    return typeof name === "string" && name.trim() ? name.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function isAngularWorkspace(projectDir: string): boolean {
  return existsSync(join(projectDir, "angular.json")) || existsSync(join(projectDir, "nx.json"));
}

export function localCliVersion(projectDir: string): string | null {
  const pkg = join(projectDir, "node_modules", "@angular", "cli", "package.json");
  if (!existsSync(pkg)) return null;
  try {
    const version = JSON.parse(readFileSync(pkg, "utf-8")).version;
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}

export function supportsMcp(version: string): boolean {
  const parts = version.split(/[.-]/).slice(0, 3).map((p) => Number.parseInt(p, 10));
  for (let i = 0; i < 3; i++) {
    const have = Number.isFinite(parts[i]) ? parts[i] : 0;
    if (have !== MIN_CLI[i]) return have > MIN_CLI[i];
  }
  return true;
}

export function codexBlock(entry: ServerEntry): string {
  const args = entry.args.map((a) => JSON.stringify(a)).join(", ");
  return `[mcp_servers.${SERVER_NAME}]\ncommand = ${JSON.stringify(entry.command)}\nargs = [${args}]\n`;
}

// The `[mcp_servers.angular-cli]` (or quoted `[mcp_servers."angular-cli"]`) table
// of a Codex config.toml as written: handles CRLF and LF, returning the exact slice
// from `text` so replacements preserve the file's line endings.
export function codexTable(text: string): { block: string; entry: ServerEntry | null } | null {
  const headers = new Set([`[mcp_servers.${SERVER_NAME}]`, `[mcp_servers."${SERVER_NAME}"]`, `[mcp_servers.'${SERVER_NAME}']`]);
  const rawLines = text.split("\n");
  const start = rawLines.findIndex((line) => headers.has(line.trim()));
  if (start < 0) return null;
  let end = start + 1;
  while (end < rawLines.length && !rawLines[end].trim().startsWith("[")) end++;
  const slice = rawLines.slice(start, end);
  while (slice.length > 1 && slice[slice.length - 1].trim() === "") slice.pop();
  const hasTrailingNl = end < rawLines.length || text.endsWith("\n");
  const block = `${slice.join("\n")}${hasTrailingNl ? "\n" : ""}`;
  const normalized = slice.map((l) => l.replace(/\r$/, "")).join("\n");
  const command = normalized.match(/^command\s*=\s*(".*")$/m);
  const args = normalized.match(/^args\s*=\s*(\[.*\])$/m);
  let entry: ServerEntry | null = null;
  try {
    if (command && args) entry = { command: JSON.parse(command[1]), args: JSON.parse(args[1]) };
  } catch {
    entry = null;
  }
  return { block, entry };
}

// The angular-cli entry the target holds now, or null when there is none;
// `undefined` entry fields mean the file could not be read as written.
export function currentEntry(projectDir: string, target: ConfigTarget): { present: boolean; entry: ServerEntry | null } {
  const file = join(projectDir, target.path);
  if (!existsSync(file)) return { present: false, entry: null };
  const text = readFileSync(file, "utf-8");
  if (target.kind === "codex-toml") {
    const table = codexTable(text);
    return table ? { present: true, entry: table.entry } : { present: false, entry: null };
  }
  try {
    const parsed = JSON.parse(text);
    if (target.kind === "opencode-json") {
      const current = parsed?.mcp?.[SERVER_NAME];
      if (current === undefined) return { present: false, entry: null };
      if (Array.isArray(current.command) && current.command.length > 0 && typeof current.command[0] === "string") {
        return { present: true, entry: { command: current.command[0], args: current.command.slice(1) } };
      }
      return { present: true, entry: null };
    }
    const current = parsed?.mcpServers?.[SERVER_NAME];
    if (current === undefined) return { present: false, entry: null };
    return { present: true, entry: { command: current.command, args: current.args } };
  } catch {
    return { present: true, entry: null };
  }
}

// Whether the target already names the server: this very entry ("same"),
// another entry this plugin writes ("ours": the other mode, or a bridge with
// other settings), or something else ("different", never touched).
export function configuredState(projectDir: string, target: ConfigTarget, entry: ServerEntry): "absent" | "same" | "ours" | "different" {
  const { present, entry: current } = currentEntry(projectDir, target);
  if (!present) return "absent";
  if (!current) return "different";
  if (JSON.stringify(current) === JSON.stringify({ command: entry.command, args: entry.args })) return "same";
  return isPluginEntry(current) ? "ours" : "different";
}
