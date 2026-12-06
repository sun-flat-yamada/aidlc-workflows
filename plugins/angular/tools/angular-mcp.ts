// angular-mcp.ts — the `aidlc angular-mcp` command (angular plugin).
//
// Adds the Angular CLI MCP server to the project's MCP configuration for the
// harness in use, when the person runs it. It never overwrites an entry of the
// same name that it did not write, and never touches other servers.
//
//   aidlc angular-mcp             add the server (the project's own CLI: local stdio, read-only, offline)
//   aidlc angular-mcp --bridge    for a project whose CLI is older than 20.2: a pinned newer CLI
//                                 started by angular-mcp-bridge.ts (downloaded from npm once)
//       --cli <x.y.z>             the newer CLI's version (implies --bridge)
//       --node <path>             the node executable the bridge runs on (implies --bridge)
//   aidlc angular-mcp --dry-run   say what would change, change nothing
//   aidlc angular-mcp --remove    remove the entry this command added
//   aidlc angular-mcp --print     print the entry for a host this command does not edit
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  BRIDGE_CLI,
  BRIDGE_NODE_RANGE,
  bridgeEntry,
  bridgeNodeFits,
  codexBlock,
  codexTable,
  configTarget,
  configuredState,
  isAngularWorkspace,
  isExactVersion,
  localCliVersion,
  SERVER_NAME,
  serverEntry,
  supportsMcp,
  type ConfigTarget,
  type ServerEntry,
} from "./angular-mcp-config.ts";

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

function snippet(entry: ServerEntry, kind?: ConfigTarget["kind"]): string {
  if (kind === "json-servers") return JSON.stringify({ servers: { [SERVER_NAME]: { type: "stdio", ...entry } } }, null, 2);
  if (kind === "opencode-json") return JSON.stringify({ mcp: { [SERVER_NAME]: { type: "local", command: [entry.command, ...entry.args] } } }, null, 2);
  return JSON.stringify({ mcpServers: { [SERVER_NAME]: entry } }, null, 2);
}

function writeEntry(projectDir: string, target: ConfigTarget, entry: ServerEntry): void {
  const file = join(projectDir, target.path);
  mkdirSync(dirname(file), { recursive: true });
  if (target.kind === "codex-toml") {
    const current = existsSync(file) ? readFileSync(file, "utf-8") : "";
    const table = codexTable(current);
    const eol = current.includes("\r\n") ? "\r\n" : "\n";
    const block = codexBlock(entry).replace(/\n/g, eol);
    if (table) {
      writeFileSync(file, current.replace(table.block, block));
      return;
    }
    const sep = current.length === 0 || current.endsWith(`${eol}${eol}`) ? "" : current.endsWith(eol) ? eol : `${eol}${eol}`;
    writeFileSync(file, `${current}${sep}${block}`);
    return;
  }
  const config = existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : {};
  if (target.kind === "json-servers") {
    config.servers = { ...(config.servers ?? {}), [SERVER_NAME]: { type: "stdio", ...entry } };
  } else if (target.kind === "opencode-json") {
    config.mcp = { ...(config.mcp ?? {}), [SERVER_NAME]: { type: "local", command: [entry.command, ...entry.args] } };
  } else {
    config.mcpServers = { ...(config.mcpServers ?? {}), [SERVER_NAME]: entry };
  }
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}

function removeEntry(projectDir: string, target: ConfigTarget): void {
  const file = join(projectDir, target.path);
  if (target.kind === "codex-toml") {
    const text = readFileSync(file, "utf-8");
    const table = codexTable(text);
    if (table) writeFileSync(file, text.replace(table.block, "").replace(/(?:\r?\n){3,}$/, "\n\n"));
    return;
  }
  const config = JSON.parse(readFileSync(file, "utf-8"));
  if (target.kind === "json-servers" && config.servers) delete config.servers[SERVER_NAME];
  else if (target.kind === "opencode-json" && config.mcp) delete config.mcp[SERVER_NAME];
  else if (config.mcpServers) delete config.mcpServers[SERVER_NAME];
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}

function flagValue(argv: string[], flag: string): string | undefined {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

// The version of the node the bridge would run on, or null when it does not start.
function nodeVersion(node: string): string | null {
  const result = spawnSync(node, ["--version"], { encoding: "utf-8", timeout: 15000 });
  return result.status === 0 ? result.stdout.trim() : null;
}

export function main(argv: string[]): number {
  const dryRun = argv.includes("--dry-run");
  const remove = argv.includes("--remove");
  const print = argv.includes("--print");
  const cli = flagValue(argv, "--cli");
  const node = flagValue(argv, "--node");
  const bridge = argv.includes("--bridge") || cli !== undefined || node !== undefined;
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const harnessDir = process.env.AIDLC_HARNESS_DIR ?? ".claude";
  const invoke = "aidlc";

  if (cli !== undefined && !(isExactVersion(cli) && supportsMcp(cli))) {
    say(`--cli takes an exact Angular CLI version with \`ng mcp\` (20.2.0 or later), for example ${BRIDGE_CLI}. Nothing changed.`);
    return 1;
  }
  if (argv.includes("--node") && !node) {
    say("--node takes the path of a node executable. Nothing changed.");
    return 1;
  }

  const entry = bridge ? bridgeEntry(harnessDir, cli ?? BRIDGE_CLI, node) : serverEntry();
  const target = configTarget(harnessDir);

  if (print || !target) {
    if (!target) say(`This command does not edit MCP settings for ${harnessDir}. Add this server where your host reads project MCP servers:`);
    say(snippet(entry, target?.kind));
    return 0;
  }

  const state = configuredState(projectDir, target, entry);
  if (remove) {
    if (state === "absent") {
      say(`${target.path} has no ${SERVER_NAME} server; nothing to remove.`);
      return 0;
    }
    if (state === "different") {
      say(`${target.path} has a ${SERVER_NAME} server this command did not write; left as it is. Remove it by hand if you want it gone.`);
      return 1;
    }
    if (!dryRun) removeEntry(projectDir, target);
    say(`${dryRun ? "Would remove" : "Removed"} the ${SERVER_NAME} server from ${target.path}.`);
    return 0;
  }

  if (!isAngularWorkspace(projectDir)) {
    say("No angular.json or nx.json in this project, so the Angular CLI MCP server has nothing to read. Nothing changed.");
    return 1;
  }
  const version = localCliVersion(projectDir);
  const notes: string[] = [];

  if (!bridge) {
    if (!version) {
      say(
        "The project's Angular CLI is not installed (node_modules/@angular/cli). Install the project's dependencies first (for example `npm ci`), then run this again. Nothing changed.",
      );
      return 1;
    }
    if (!supportsMcp(version)) {
      say(`The project's Angular CLI is ${version}; \`ng mcp\` needs 20.2 or later. Nothing changed.`);
      say(
        `To use the server anyway, \`${invoke} angular-mcp --bridge\` runs Angular CLI ${BRIDGE_CLI} beside the project (downloaded from npm on its first start, ` +
          `on Node.js ${BRIDGE_NODE_RANGE}, which \`--node <path>\` can point to). It reads the workspace with \`list_projects\`; its coding guide is for current Angular, not ${version}.`,
      );
      return 1;
    }
  } else {
    if (version && supportsMcp(version)) {
      notes.push(`The project's own Angular CLI ${version} has \`ng mcp\`; \`${invoke} angular-mcp\` without --bridge uses it with nothing downloaded.`);
    }
    if (!version) notes.push("The project's dependencies are not installed, so the server can list the workspace but not its installed Angular version until `npm ci` (or equivalent) has run.");
    const pinned = cli ?? BRIDGE_CLI;
    const have = nodeVersion(node ?? "node");
    if (!have) {
      notes.push(`\`${node ?? "node"}\` does not start here, so the bridge cannot either. Point it at a Node.js ${BRIDGE_NODE_RANGE} with --node <path>.`);
    } else if (pinned === BRIDGE_CLI && !bridgeNodeFits(have)) {
      notes.push(
        `\`${node ?? "node"}\` is ${have}; Angular CLI ${BRIDGE_CLI} needs Node.js ${BRIDGE_NODE_RANGE}. Run this again with --node <path to such a node>; the project keeps its own Node.js.`,
      );
    }
  }

  if (state === "same") {
    say(`${target.path} already runs the ${SERVER_NAME} server (${bridge ? `bridge, Angular CLI ${cli ?? BRIDGE_CLI}` : `Angular CLI ${version}`}, local, read-only, offline).`);
    for (const line of notes) say(line);
    return 0;
  }
  if (state === "different") {
    say(`${target.path} already has a ${SERVER_NAME} server with other settings; left as it is. To use this plugin's settings, remove that entry and run this again, or set it by hand to:`);
    say(snippet(entry, target.kind));
    return 1;
  }
  if (!dryRun) writeEntry(projectDir, target, entry);
  const verb = state === "ours" ? (dryRun ? "Would replace" : "Replaced") : dryRun ? "Would add" : "Added";
  const what = bridge
    ? `a bridge to Angular CLI ${cli ?? BRIDGE_CLI} on this machine (downloaded from npm on its first start, then read-only and offline)`
    : `the project's own Angular CLI ${version} on this machine, read-only and offline`;
  say(
    `${verb} the ${SERVER_NAME} server ${state === "ours" ? "in" : "to"} ${target.path}: ${what}. ` +
      `Restart your AI tool (or reload its MCP servers) to pick it up; undo with \`${invoke} angular-mcp --remove\`.`,
  );
  for (const line of notes) say(line);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
