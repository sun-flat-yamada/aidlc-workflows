// angular-boundary-lib.ts — the Reuse / Append-only boundary check (angular plugin).
//
// The person approves, in P1, which existing files a change must not touch
// (Reuse) and which it may only add lines to (Append-only). They are written in
// the space's project.md (`- Reuse（変更しない）: \`src/app/core/**\``) or in the
// plan's Change Impact Map (`| Reuse | src/app/core/** | ... |`). This reads
// those lists and a `git diff --numstat` from a base, and reports a Reuse file
// that changed, an Append-only file that lost lines, and a changed dependency
// manifest. It reads only; it never reverts. Self-contained (no core import).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface Boundaries {
  reuse: string[];
  appendOnly: string[];
  /** Entries still holding a template placeholder (`<...>`). */
  unfilled: string[];
}

export interface FileChange {
  path: string;
  added: number;
  deleted: number;
}

export interface BoundaryFinding {
  level: "error" | "warning";
  file: string;
  message: string;
}

export interface BoundaryResult {
  pass: boolean;
  findings: BoundaryFinding[];
  warnings: BoundaryFinding[];
  checked: number;
}

// package.json and the lock files: the guide never changes versions (and so node_modules).
const MANIFESTS = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/;

/** The patterns of a list cell: backticked items when there are any, else comma-separated words without notes. */
function patternsOf(cell: string): string[] {
  const ticked = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
  const raw = ticked.length ? ticked : cell.split(/[,、]/);
  return raw
    .map((p) => p.replace(/[（(][^）)]*[）)]/g, "").replace(/[…]|\.\.\.$/g, "").trim())
    .filter((p) => p && p !== "—" && p !== "-" && !/^[（(]?無し[）)]?$/.test(p));
}

/** Reuse and Append-only lists from project.md lines or a Change Impact Map table. */
export function parseBoundaries(text: string): Boundaries {
  const out: Boundaries = { reuse: [], appendOnly: [], unfilled: [] };
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const bullet = /^\s*[-*]\s*(Reuse|Append-only)\b[^:：]*[:：]\s*(.+)$/i.exec(line);
    const row = /^\s*\|\s*(Reuse|Append-only)\s*\|([^|]*)\|/i.exec(line);
    const m = bullet ?? row;
    if (!m) continue;
    const list = m[1].toLowerCase() === "reuse" ? out.reuse : out.appendOnly;
    for (const p of patternsOf(m[2])) {
      if (/[<>]/.test(p)) out.unfilled.push(`${m[1]}: ${p}`);
      else if (!list.includes(p)) list.push(p);
    }
  }
  return out;
}

/** `src/app/core/**` as a RegExp over repository-relative paths; a directory name covers what is under it. */
export function globToRegExp(glob: string): RegExp {
  const g = glob.replace(/\\/g, "/").replace(/^\.\//, "");
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*" && g[i + 1] === "*") {
      re += g[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += g[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}${g.endsWith("/") ? ".*" : /[*?]/.test(g) ? "" : "(?:/.*)?"}$`);
}

/**
 * The working tree against `base`: `git diff --numstat` (a rename is a delete and
 * an add, so a moved Reuse file counts) plus the untracked files, as added.
 */
export function diffNumstat(projectDir: string, base: string): FileChange[] | string {
  const r = spawnSync("git", ["diff", "--numstat", "--no-renames", base, "--"], { cwd: projectDir, encoding: "utf-8" });
  if (r.status !== 0) return (r.stderr || r.stdout || `git diff ${base} failed`).trim();
  const changes = r.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [a, d, ...rest] = line.split("\t");
      // A binary file shows "-": count it as changed, never as append-only.
      return { path: rest.join("\t"), added: a === "-" ? 1 : Number(a), deleted: d === "-" ? 1 : Number(d) };
    });
  const untracked = spawnSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: projectDir, encoding: "utf-8" });
  if (untracked.status === 0) for (const path of untracked.stdout.split("\n").filter(Boolean)) changes.push({ path, added: 1, deleted: 0 });
  return changes;
}

export function checkBoundaries(b: Boundaries, changes: FileChange[]): BoundaryResult {
  const findings: BoundaryFinding[] = [];
  const warnings: BoundaryFinding[] = [];
  for (const u of b.unfilled) findings.push({ level: "error", file: "-", message: `the boundary is not filled in yet: ${u}` });
  const reuse = b.reuse.map((p) => [p, globToRegExp(p)] as const);
  const append = b.appendOnly.map((p) => [p, globToRegExp(p)] as const);
  for (const c of changes) {
    const r = reuse.find(([, re]) => re.test(c.path));
    const a = append.find(([, re]) => re.test(c.path));
    if (a && c.deleted > 0) {
      findings.push({ level: "error", file: c.path, message: `Append-only (${a[0]}): ${c.deleted} line(s) removed or changed; only added lines are allowed (undo that edit and append instead)` });
    } else if (r && !a) {
      findings.push({ level: "error", file: c.path, message: `Reuse (${r[0]}): changed (+${c.added} -${c.deleted}); this file is imported, never edited (undo it and reach the goal in the Unit's own files)` });
    }
    if (MANIFESTS.test(c.path)) warnings.push({ level: "warning", file: c.path, message: "a dependency manifest changed; this change does not upgrade or add packages unless the person decided it" });
  }
  if (b.reuse.length === 0 && b.appendOnly.length === 0 && b.unfilled.length === 0) {
    warnings.push({ level: "warning", file: "-", message: "no Reuse or Append-only list found; nothing to hold the change to" });
  }
  return { pass: findings.length === 0, findings, warnings, checked: changes.length };
}

/** The project.md files of the AI-DLC spaces (`aidlc/spaces/<space>/memory/project.md`). */
export function spaceMemories(projectDir: string): string[] {
  const spaces = join(projectDir, "aidlc", "spaces");
  if (!existsSync(spaces)) return [];
  return readdirSync(spaces)
    .sort()
    .map((s) => join(spaces, s, "memory", "project.md"))
    .filter((p) => existsSync(p));
}

export function readBoundaries(files: string[]): Boundaries {
  const all: Boundaries = { reuse: [], appendOnly: [], unfilled: [] };
  for (const f of files) {
    const b = parseBoundaries(readFileSync(f, "utf-8"));
    for (const p of b.reuse) if (!all.reuse.includes(p)) all.reuse.push(p);
    for (const p of b.appendOnly) if (!all.appendOnly.includes(p)) all.appendOnly.push(p);
    all.unfilled.push(...b.unfilled);
  }
  return all;
}
