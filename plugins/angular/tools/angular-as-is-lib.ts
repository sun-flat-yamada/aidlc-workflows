// angular-as-is-lib.ts — the Angular structures a code-only graph does not see (angular plugin).
//
// graphify with no LLM (GRAPHIFY_BACKEND=none) treats `.html` as a document,
// not code, and skips OpenAPI files, so its graph has no edge from a template to
// the child components it uses, and the coverage count says nothing about
// screens opened outside the router or HTTP calls that bypass the shared API
// wrapper. This lists them from the source, each with path:line:
//
// - routes (`path` -> `component` / `loadChildren` / `redirectTo`), the
//   entrypoints by URL;
// - dialogs and modals opened by component class (`.open(SomeComponent`);
// - `@Component`s that no template, route, dialog, bootstrap list or other code
//   names (a candidate dead component: not to go into the reuse catalog);
// - direct HTTP calls (`<HttpClient field>.get/post/...`, and the same through
//   wrapper classes the team names).
//
// `checkMentions` then says which of them the P1 records do not name. It reads
// the source with comments removed and regular expressions, not a TypeScript
// parser: the plugin carries no dependency. Self-contained (no core import).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { sourceRoots } from "./angular-bindings-lib.ts";

export interface Place {
  file: string;
  line: number;
}
export interface Route extends Place {
  path: string;
  component?: string;
  loadChildren?: string;
  redirectTo?: string;
}
export interface Dialog extends Place {
  component: string;
}
export interface ComponentInfo extends Place {
  name: string;
  selector?: string;
}
export interface HttpCall extends Place {
  method: string;
  via: string;
}
export interface AsIsScan {
  routes: Route[];
  dialogs: Dialog[];
  components: ComponentInfo[];
  unreferenced: ComponentInfo[];
  http: HttpCall[];
  files: number;
}

const SKIP = new Set(["node_modules", "dist", "coverage", ".angular", ".git", "aidlc", "e2e", "acceptance"]);
const HTTP_METHODS = "get|post|put|patch|delete|head|options|request|jsonp";

function walk(dir: string, out: string[]): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names.sort()) {
    if (SKIP.has(name) || name.startsWith(".")) continue;
    const path = join(dir, name);
    let isDir = false;
    try {
      isDir = statSync(path).isDirectory();
    } catch {
      continue;
    }
    if (isDir) walk(path, out);
    else if (/\.(ts|html)$/.test(name) && !/\.(spec|test)\.ts$/.test(name) && !name.endsWith(".d.ts")) out.push(path);
  }
}

/** Comments replaced by spaces (newlines kept); strings kept, since routes and selectors live in them. */
function stripComments(text: string, html: boolean): string {
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  if (html) return text.replace(/<!--[\s\S]*?-->/g, blank);
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (c === "/" && n === "/") {
      const end = text.indexOf("\n", i);
      const stop = end < 0 ? text.length : end;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const lineAt = (text: string, index: number) => text.slice(0, index).split("\n").length;

/** The object literal around `index`: from its `{` to the matching `}`, with nested objects cut out. */
function enclosingObject(text: string, index: number): string | null {
  let depth = 0;
  let open = -1;
  for (let i = index; i >= 0; i--) {
    if (text[i] === "}") depth++;
    else if (text[i] === "{") {
      if (depth === 0) {
        open = i;
        break;
      }
      depth--;
    }
  }
  if (open < 0) return null;
  let own = "";
  depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return own;
    else if (depth === 1) own += c;
  }
  return null;
}

/** Routes, dialogs, components and HTTP calls of the app's source roots. `wrappers` are extra class names whose instances make HTTP calls. */
export function scanAngular(projectDir: string, wrappers: string[] = []): AsIsScan {
  const files: string[] = [];
  for (const root of sourceRoots(projectDir)) walk(root, files);
  const rel = (f: string) => relative(projectDir, f).split("\\").join("/");
  const texts = new Map(files.map((f) => [f, stripComments(readFileSync(f, "utf-8"), f.endsWith(".html"))]));
  const routes: Route[] = [];
  const dialogs: Dialog[] = [];
  const components: ComponentInfo[] = [];
  const http: HttpCall[] = [];
  const bootstrap = new Set<string>();
  const clients = ["HttpClient", ...wrappers].map((w) => w.replace(/[^\w$]/g, "")).filter(Boolean);

  for (const [file, text] of texts) {
    if (!file.endsWith(".ts")) continue;
    // Routes: every `path: '...'` inside a Routes array or a RouterModule call.
    if (/\bRoutes\b|RouterModule\s*\.\s*for(?:Root|Child)|provideRouter/.test(text)) {
      for (const m of text.matchAll(/\bpath\s*:\s*(['"`])([^'"`]*)\1/g)) {
        const own = enclosingObject(text, m.index ?? 0);
        if (!own) continue;
        const component = /\bcomponent\s*:\s*([A-Z][\w$]*)/.exec(own)?.[1];
        const lazyComponent = /\bloadComponent\s*:[^,]*?then\s*\(\s*\(?\s*\w+\s*\)?\s*=>\s*\w+\.([\w$]+)/.exec(own)?.[1];
        const loadChildren = /\bloadChildren\s*:\s*(?:(['"`])([^'"`]+)\1|[^,]*?import\s*\(\s*(['"`])([^'"`]+)\3)/.exec(own);
        const redirectTo = /\bredirectTo\s*:\s*(['"`])([^'"`]*)\1/.exec(own)?.[2];
        routes.push({
          file: rel(file),
          line: lineAt(text, m.index ?? 0),
          path: m[2],
          ...(component || lazyComponent ? { component: component ?? lazyComponent } : {}),
          ...(loadChildren ? { loadChildren: loadChildren[2] ?? loadChildren[4] } : {}),
          ...(redirectTo !== undefined ? { redirectTo } : {}),
        });
      }
    }
    // Dialogs and modals opened by component class.
    for (const m of text.matchAll(/\.\s*open\s*(?:<[^>()]*>)?\s*\(\s*([A-Z][\w$]*)/g)) dialogs.push({ file: rel(file), line: lineAt(text, m.index ?? 0), component: m[1] });
    for (const m of text.matchAll(/\bbootstrap\s*:\s*\[([^\]]*)\]/g)) for (const n of m[1].split(",")) if (n.trim()) bootstrap.add(n.trim());
    for (const m of text.matchAll(/\bbootstrapApplication\s*\(\s*([\w$]+)/g)) bootstrap.add(m[1]);
    // Components.
    for (const m of text.matchAll(/@Component\s*\(\s*\{/g)) {
      const at = m.index ?? 0;
      const head = text.slice(at, at + 4000);
      const selector = /\bselector\s*:\s*(['"`])([^'"`]+)\1/.exec(head)?.[2];
      const name = /\bclass\s+([\w$]+)/.exec(head)?.[1];
      if (name) components.push({ file: rel(file), line: lineAt(text, at), name, ...(selector ? { selector } : {}) });
    }
    // Direct HTTP calls, through fields typed with HttpClient or a named wrapper, or `inject(HttpClient)`.
    const fields = new Set<string>();
    for (const c of clients) {
      for (const f of text.matchAll(new RegExp(`([\\w$]+)\\s*[!?]?\\s*:\\s*${c}\\b`, "g"))) fields.add(f[1]);
      for (const f of text.matchAll(new RegExp(`([\\w$]+)\\s*=\\s*inject\\s*\\(\\s*${c}\\s*\\)`, "g"))) fields.add(f[1]);
    }
    for (const f of fields) {
      for (const m of text.matchAll(new RegExp(`\\b${f.replace(/\$/g, "\\$")}\\s*\\.\\s*(${HTTP_METHODS})\\s*[<(]`, "g"))) {
        http.push({ file: rel(file), line: lineAt(text, m.index ?? 0), method: m[1].toUpperCase(), via: f });
      }
    }
  }

  // A component is referenced when a template uses its selector, a route, dialog or bootstrap names it,
  // or code other than its own file, an NgModule and a spec names its class.
  const templates = [...texts].filter(([f]) => f.endsWith(".html")).map(([, t]) => t);
  const inlineTemplates = [...texts]
    .filter(([f]) => f.endsWith(".ts"))
    .flatMap(([, t]) => [...t.matchAll(/\btemplate\s*:\s*(`[\s\S]*?`|'[^']*'|"[^"]*")/g)].map((m) => m[1]));
  const markup = [...templates, ...inlineTemplates].join("\n");
  const named = new Set([...routes.map((r) => r.component), ...dialogs.map((d) => d.component), ...bootstrap].filter(Boolean) as string[]);
  const usesSelector = (selector: string) =>
    selector.split(",").some((one) => {
      const s = one.trim();
      const element = /^[a-z][\w-]*/.exec(s)?.[0];
      const attr = /\[([\w-]+)/.exec(s)?.[1];
      return (element && new RegExp(`<${element}(?![\\w-])`).test(markup)) || (attr && new RegExp(`(?<![\\w-])\\[?${attr}\\]?(?![\\w-])`).test(markup));
    });
  const unreferenced = components.filter((c) => {
    if (named.has(c.name) || (c.selector && usesSelector(c.selector))) return false;
    const re = new RegExp(`\\b${c.name}\\b`);
    return ![...texts].some(([f, t]) => f.endsWith(".ts") && rel(f) !== c.file && !f.endsWith(".module.ts") && re.test(t));
  });
  return { routes, dialogs, components, unreferenced, http, files: files.length };
}

export interface MentionResult {
  pass: boolean;
  missing: string[];
  checked: number;
}

/** Which listed structures the P1 records do not name (by class name, lazy module path or file path). */
export function checkMentions(scan: AsIsScan, records: string): MentionResult {
  const missing: string[] = [];
  let checked = 0;
  const has = (s: string) => records.includes(s);
  for (const r of scan.routes) {
    if (r.redirectTo !== undefined && !r.component && !r.loadChildren) continue;
    checked++;
    const lazy = r.loadChildren ? [r.loadChildren, basename(r.loadChildren).replace(/#.*$/, ""), r.loadChildren.split("#")[1]].filter(Boolean) : [];
    const keys = [r.component, ...lazy].filter(Boolean) as string[];
    if (keys.length && !keys.some(has)) missing.push(`route '${r.path}' (${keys[0]}) at ${r.file}:${r.line}`);
  }
  for (const d of scan.dialogs) {
    checked++;
    if (!has(d.component)) missing.push(`dialog ${d.component} opened at ${d.file}:${d.line}`);
  }
  for (const c of scan.unreferenced) {
    checked++;
    if (!has(c.name)) missing.push(`unreferenced component ${c.name} at ${c.file}:${c.line} (say whether it is dead code, and keep it out of the reuse catalog)`);
  }
  for (const h of scan.http) {
    checked++;
    if (!has(h.file) && !has(basename(h.file))) missing.push(`direct HTTP call ${h.method} via ${h.via} at ${h.file}:${h.line}`);
  }
  return { pass: missing.length === 0, missing, checked };
}

export function renderScan(scan: AsIsScan): string {
  const lines = [`# Angular as-is scan (${scan.files} file(s))`, "", "## Routes", "", "| Path | Component / lazy module / redirect | Where |", "| --- | --- | --- |"];
  for (const r of scan.routes) lines.push(`| \`${r.path}\` | ${r.component ?? (r.loadChildren ? `lazy: ${r.loadChildren}` : r.redirectTo !== undefined ? `-> ${r.redirectTo}` : "-")} | ${r.file}:${r.line} |`);
  lines.push("", "## Dialogs and modals opened in code", "", "| Component | Where |", "| --- | --- |");
  for (const d of scan.dialogs) lines.push(`| ${d.component} | ${d.file}:${d.line} |`);
  lines.push("", "## Components no template, route, dialog or code names", "", "| Component | Selector | Where |", "| --- | --- | --- |");
  for (const c of scan.unreferenced) lines.push(`| ${c.name} | ${c.selector ?? "-"} | ${c.file}:${c.line} |`);
  lines.push("", "## Direct HTTP calls", "", "| Method | Via | Where |", "| --- | --- | --- |");
  for (const h of scan.http) lines.push(`| ${h.method} | ${h.via} | ${h.file}:${h.line} |`);
  return `${lines.join("\n")}\n`;
}

export function existingFiles(projectDir: string, paths: string[]): string[] {
  return paths.map((p) => (p.startsWith("/") ? p : join(projectDir, p))).filter((p) => existsSync(p));
}
