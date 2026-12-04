// angular-ui-ids.ts — the `aidlc angular-ui-ids` command (angular plugin).
//
//   aidlc angular-ui-ids <design.html> [--list] [--apply <map.yaml>] [--assign <n>=<ui-id>]... [--ignore <n>=<reason>]...
//                        [--write | --out <file>] [--record <map.yaml>] [--json]
//
// Checks a designer's HTML for data-ui-id (pressable elements without one,
// duplicates, malformed ids), adds ids by element number (--assign) or marks an
// element as not part of the screen (--ignore), records where each id sits
// (--record) and puts the ids back on a replaced HTML (--apply). Changes are
// printed and not written unless --write (in place) or --out is given; only
// attributes are added, nothing else in the file changes.
// Exit 0 when every pressable element has an id and nothing was left unresolved,
// 1 otherwise, 2 on bad usage.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { applyMap, describe, type HtmlElement, parseHtml, readMap, recordMap, renderMap, reportIds, spliceAttributes, UI_ID } from "./angular-ui-ids-lib.ts";

const USAGE =
  "usage: aidlc angular-ui-ids <design.html> [--list] [--apply <map.yaml>] [--assign <n>=<ui-id>]... [--ignore <n>=<reason>]... [--write | --out <file>] [--record <map.yaml>] [--json]\n";

export function main(argv: string[]): number {
  let file: string | undefined;
  let apply: string | undefined;
  let record: string | undefined;
  let out: string | undefined;
  let write = false;
  let list = false;
  let json = false;
  const assigns: string[] = [];
  const ignores: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") apply = argv[++i] ?? "";
    else if (a === "--record") record = argv[++i] ?? "";
    else if (a === "--out") out = argv[++i] ?? "";
    else if (a === "--assign") assigns.push(argv[++i] ?? "");
    else if (a === "--ignore") ignores.push(argv[++i] ?? "");
    else if (a === "--write") write = true;
    else if (a === "--list") list = true;
    else if (a === "--json") json = true;
    else if (a.startsWith("--")) {
      process.stderr.write(`unknown flag ${a}\n${USAGE}`);
      return 2;
    } else if (!file) file = a;
    else {
      process.stderr.write(`one HTML file at a time (got ${file} and ${a})\n${USAGE}`);
      return 2;
    }
  }
  if (!file || apply === "" || record === "" || out === "" || [...assigns, ...ignores].some((x) => !/^\d+=./.test(x)) || (write && out)) {
    process.stderr.write(USAGE);
    return 2;
  }
  const projectDir = process.env.AIDLC_PROJECT_DIR ?? process.cwd();
  const path = resolve(projectDir, file);
  if (!existsSync(path)) {
    process.stdout.write(`${file}: not found\n`);
    return 1;
  }
  const original = readFileSync(path, "utf-8");
  let html = original;
  const lines: string[] = [];
  const problems: string[] = [];
  let applied: ReturnType<typeof applyMap> | null = null;
  // What the apply left open, settled when the same run names the id (--assign) or the element (--assign / --ignore).
  const open: { id: string; n?: number; text: string }[] = [];

  if (apply) {
    const mapPath = resolve(projectDir, apply);
    let raw: unknown;
    try {
      raw = Bun.YAML.parse(readFileSync(mapPath, "utf-8"));
    } catch (e) {
      process.stdout.write(`${apply}: ${existsSync(mapPath) ? `does not parse: ${e instanceof Error ? e.message : String(e)}` : "not found"}\n`);
      return 1;
    }
    const map = readMap(raw);
    if (typeof map === "string") {
      process.stdout.write(`${apply}: ${map}\n`);
      return 1;
    }
    applied = applyMap(html, map);
    html = applied.html;
    lines.push(`Apply ${apply}: ${applied.attached.length} attached, ${applied.kept.length} already there, ${applied.ignored} marked data-ui-ignore`);
    for (const a of applied.attached) lines.push(`  + #${a.n} data-ui-id="${a.id}" (score ${a.score})`);
    for (const c of applied.conflicts) open.push({ id: c.id, text: `${c.id}: ${c.message}` });
    for (const a of applied.ambiguous) open.push({ id: a.id, text: `${a.id}: more than one element matches equally well, nothing attached: ${a.candidates.join(" | ")} (pick one with --assign <n>=${a.id.startsWith("ignore ") ? "<ui-id>" : a.id})` });
    for (const u of applied.unsure)
      open.push({
        id: u.id,
        n: u.n,
        text: `${u.id}: the best match ${u.element} has other text ("${u.was}" before); nothing attached until a person confirms it (${u.ignore ? `--ignore ${u.n}=<reason>` : `--assign ${u.n}=${u.id}`}), or it is a new element`,
      });
    for (const id of applied.notFound) open.push({ id, text: `${id}: no element of the new HTML matches it (removed by the designer, or changed beyond recognition: --assign <n>=${id}, or ask the designer)` });
  }
  const namedIds = new Set<string>();
  const namedNs = new Set<number>();

  if (assigns.length || ignores.length) {
    const els = parseHtml(html);
    const byN = new Map(els.map((e) => [e.n, e]));
    const used = new Set(els.map((e) => e.attrs.get("data-ui-id")).filter((x): x is string => x !== undefined));
    const edits: { el: HtmlElement; name: string; value: string }[] = [];
    const touched = new Set<number>();
    for (const [flag, items] of [
      ["--assign", assigns],
      ["--ignore", ignores],
    ] as const) {
      for (const item of items) {
        const eq = item.indexOf("=");
        const n = Number(item.slice(0, eq));
        const value = item.slice(eq + 1).trim();
        const el = byN.get(n);
        if (!el) problems.push(`${flag} ${item}: there is no element #${n} (see --list)`);
        else if (touched.has(n)) problems.push(`${flag} ${item}: #${n} is already named in this run`);
        else if (el.attrs.has("data-ui-id") || el.attrs.has("data-ui-ignore")) problems.push(`${flag} ${item}: ${describe(el)} already carries ${el.attrs.has("data-ui-id") ? `data-ui-id="${el.attrs.get("data-ui-id")}"` : "data-ui-ignore"}`);
        else if (flag === "--assign" && !UI_ID.test(value)) problems.push(`${flag} ${item}: "${value}" is not a ui-id (kebab-case: ${UI_ID.source})`);
        else if (flag === "--assign" && used.has(value)) problems.push(`${flag} ${item}: data-ui-id="${value}" is already in the file`);
        else {
          touched.add(n);
          namedNs.add(n);
          if (flag === "--assign") {
            used.add(value);
            namedIds.add(value);
          }
          edits.push({ el, name: flag === "--assign" ? "data-ui-id" : "data-ui-ignore", value });
          lines.push(`  + ${describe(el)} ${flag === "--assign" ? `data-ui-id="${value}"` : `data-ui-ignore="${value}"`}`);
        }
      }
    }
    html = spliceAttributes(html, edits);
  }

  const unresolved = open.filter((o) => !namedIds.has(o.id) && !(o.n !== undefined && namedNs.has(o.n)));
  for (const o of unresolved) problems.push(o.text);
  const changed = html !== original;
  let written: string | null = null;
  if (changed && (write || out)) {
    const target = out ? resolve(projectDir, out) : path;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, html);
    written = relative(projectDir, target).split("\\").join("/");
    lines.push(`Wrote ${written}`);
  } else if (changed) lines.push("Dry run: nothing written (add --write to change the file in place, or --out <file>)");

  if (record) {
    if (unresolved.length) problems.push(`--record: ${unresolved.length} id(s) of ${apply} are not resolved yet; recording now would drop them from the map (resolve them with --assign or ask the designer, then record)`);
    else if (changed && !written) problems.push("--record: the changes above are not written yet; add --write or --out so the map matches the file");
    else {
      const target = resolve(projectDir, record);
      const htmlFile = written ? resolve(projectDir, written) : path;
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, renderMap(recordMap(html, relative(dirname(target), htmlFile).split("\\").join("/"))));
      lines.push(`Recorded ${relative(projectDir, target).split("\\").join("/")}`);
    }
  }

  const report = reportIds(html);
  for (const d of report.duplicates) problems.push(`data-ui-id="${d}" is on more than one element`);
  for (const d of report.invalid) problems.push(`data-ui-id="${d}" is not kebab-case (${UI_ID.source})`);
  for (const m of report.missing) problems.push(`${describe(m)} can be pressed or typed into but has no data-ui-id (--assign ${m.n}=<ui-id>, or --ignore ${m.n}=<reason> when it is not part of the screen)`);

  if (json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          pass: problems.length === 0,
          ids: report.ids,
          missing: report.missing.map((m) => ({ n: m.n, element: describe(m) })),
          duplicates: report.duplicates,
          invalid: report.invalid,
          ignored: report.ignored,
          apply: applied && { attached: applied.attached, kept: applied.kept, ignored: applied.ignored, conflicts: applied.conflicts, ambiguous: applied.ambiguous, unsure: applied.unsure, notFound: applied.notFound },
          changed,
          written,
          problems,
        },
        null,
        2,
      )}\n`,
    );
  } else {
    if (list)
      for (const el of parseHtml(html)) {
        const id = el.attrs.get("data-ui-id");
        process.stdout.write(`${describe(el)}${id !== undefined ? `  data-ui-id="${id}"` : ""}${el.attrs.has("data-ui-ignore") ? "  (ignored)" : ""}\n`);
      }
    for (const l of lines) process.stdout.write(`${l}\n`);
    for (const p of problems) process.stdout.write(`ERROR ${p}\n`);
    process.stdout.write(`${report.ids.length} data-ui-id(s), ${report.missing.length} pressable element(s) without one, ${problems.length} error(s)\n`);
  }
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
