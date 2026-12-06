// angular-ui-ids-lib.ts — data-ui-id in a designer's HTML (angular plugin).
//
// A designer's static HTML usually comes without `data-ui-id`, and every new
// version of it drops the ids again. This library:
//   - scans the HTML into elements (a small, forgiving tokenizer: designer HTML
//     is not always well formed, and the file must be changed in place without
//     reformatting it, which a DOM round trip would do),
//   - lists the elements a person can press or type into that carry no id,
//   - adds attributes by splicing text into the start tag, nothing else,
//   - records a locator for each id (tag, text, classes, stable attributes, the
//     parent's text, the position) and re-applies it to a replaced HTML by
//     scoring, refusing to guess when two elements match equally well.
// Self-contained; no dependency.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
// Their content is text (or code), never elements: a "<button>" inside a textarea is its default value.
const RAW = new Set(["script", "style", "textarea", "title"]);
// An open element of the same kind is closed by these start tags (the HTML optional end tags designers rely on).
const AUTO_CLOSE: Record<string, string[]> = { li: ["li"], option: ["option"], tr: ["tr", "td", "th"], td: ["td", "th"], th: ["td", "th"], dt: ["dt", "dd"], dd: ["dt", "dd"], p: ["p"] };
const INTERACTIVE_TAGS = new Set(["button", "select", "textarea"]);
const INTERACTIVE_ROLES = new Set(["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "slider", "spinbutton", "combobox", "textbox", "searchbox"]);
/** Attributes that tell an element apart and rarely change between design versions. */
const STABLE_ATTRS = ["id", "name", "type", "role", "aria-label", "href", "for", "title", "placeholder"];
const STRONG_ATTRS = new Set(["id", "name", "aria-label"]);
export const UI_ID = /^[a-z][a-z0-9-]*$/;

export interface HtmlElement {
  /** Position among all elements of the document, from 1 (what `--assign` and `--ignore` name). */
  n: number;
  tag: string;
  attrs: Map<string, string>;
  /** Offset where a new attribute goes: after the last attribute of the start tag. */
  insertAt: number;
  parent: HtmlElement | null;
  children: HtmlElement[];
  text: string;
}

const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
export const normalize = (s: string) => s.replace(/\s+/g, " ").trim();

/** Every element of an HTML text, in document order. Comments, doctype and script/style contents are skipped. */
export function parseHtml(html: string): HtmlElement[] {
  const all: HtmlElement[] = [];
  const stack: HtmlElement[] = [];
  const addText = (t: string) => {
    if (!t) return;
    const s = decode(t);
    for (const el of stack) el.text += s;
  };
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      addText(html.slice(i));
      break;
    }
    addText(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<![CDATA[", lt)) {
      const end = html.indexOf("]]>", lt + 9);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (html[lt + 1] === "!" || html[lt + 1] === "?") {
      const end = html.indexOf(">", lt);
      i = end < 0 ? html.length : end + 1;
      continue;
    }
    const close = /^<\/([A-Za-z][\w:-]*)\s*>/.exec(html.slice(lt, lt + 200));
    if (close) {
      const tag = close[1].toLowerCase();
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at >= 0) stack.length = at;
      i = lt + close[0].length;
      continue;
    }
    const open = /^<([A-Za-z][\w:-]*)/.exec(html.slice(lt, lt + 100));
    if (!open) {
      addText("<");
      i = lt + 1;
      continue;
    }
    const tag = open[1].toLowerCase();
    // Attributes, honouring quotes so a ">" inside a value does not end the tag.
    const attrs = new Map<string, string>();
    let j = lt + open[0].length;
    let lastAttrEnd = j;
    let selfClosing = false;
    const attrRe = /\s*([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;
    for (;;) {
      if (j >= html.length) break;
      const ws = /\s*/y;
      ws.lastIndex = j;
      ws.exec(html);
      const k = ws.lastIndex;
      if (html[k] === ">") {
        j = k + 1;
        break;
      }
      if (html.startsWith("/>", k)) {
        selfClosing = true;
        j = k + 2;
        break;
      }
      if (html[k] === "/") {
        j = k + 1;
        continue;
      }
      attrRe.lastIndex = j;
      const m = attrRe.exec(html);
      if (!m || m[0].length === 0) {
        j = k + 1;
        continue;
      }
      attrs.set(m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4] ?? ""));
      j = attrRe.lastIndex;
      lastAttrEnd = j;
    }
    const closers = AUTO_CLOSE[tag];
    if (closers && stack.length && closers.includes(stack[stack.length - 1].tag)) stack.pop();
    const parent = stack.length ? stack[stack.length - 1] : null;
    const el: HtmlElement = { n: all.length + 1, tag, attrs, insertAt: lastAttrEnd, parent, children: [], text: "" };
    all.push(el);
    parent?.children.push(el);
    i = j;
    if (RAW.has(tag)) {
      const end = html.toLowerCase().indexOf(`</${tag}`, i);
      i = end < 0 ? html.length : end;
      continue;
    }
    if (!VOID.has(tag) && !selfClosing) stack.push(el);
  }
  for (const el of all) el.text = normalize(el.text);
  return all;
}

const classesOf = (el: HtmlElement) => (el.attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
const signature = (el: HtmlElement) => [el.tag, ...[...classesOf(el)].sort()].join(".");

/** True for an element a person can press or type into. */
export function isInteractive(el: HtmlElement): boolean {
  if (INTERACTIVE_TAGS.has(el.tag)) return true;
  if (el.tag === "input") return (el.attrs.get("type") ?? "").toLowerCase() !== "hidden";
  if (el.tag === "a") return el.attrs.has("href");
  const role = (el.attrs.get("role") ?? "").toLowerCase();
  if (INTERACTIVE_ROLES.has(role)) return true;
  if ([...el.attrs.keys()].some((k) => k === "onclick" || k === "contenteditable" || k === "(click)")) return true;
  const tab = el.attrs.get("tabindex");
  return tab !== undefined && Number(tab) >= 0;
}

const LIST_ITEMS = new Set(["li", "tr", "option", "dt", "dd"]);
const LISTS = new Set(["ul", "ol", "tbody", "thead", "table", "select", "dl", "datalist"]);
const LIST_ROLES = new Set(["list", "listbox", "grid", "rowgroup", "table", "tree", "treegrid", "feed"]);
const ITEM_ROLES = new Set(["listitem", "row", "treeitem", "article"]);
/** A list row: a container that is an item of a list, never a pressable element itself. */
const isListItem = (el: HtmlElement) =>
  !isInteractive(el) &&
  (LIST_ITEMS.has(el.tag) ||
    ITEM_ROLES.has((el.attrs.get("role") ?? "").toLowerCase()) ||
    (!!el.parent && (LISTS.has(el.parent.tag) || LIST_ROLES.has((el.parent.attrs.get("role") ?? "").toLowerCase()))));

/**
 * True when the element sits in a sample copy of a repeated list row: a later row
 * (or inside one) with the same tag and classes as an earlier row that carries a
 * data-ui-id. Only the representative row of a list carries ids. Two buttons that
 * look alike are never copies of each other: each must be named.
 */
export function inRepeatCopy(el: HtmlElement): boolean {
  for (let cur: HtmlElement | null = el; cur; cur = cur.parent) {
    if (cur.attrs.has("data-ui-id") || !cur.parent || !isListItem(cur)) continue;
    const sig = signature(cur);
    const siblings = cur.parent.children;
    const idx = siblings.indexOf(cur);
    if (siblings.slice(0, idx).some((s) => s.attrs.has("data-ui-id") && isListItem(s) && signature(s) === sig)) return true;
  }
  return false;
}

const bodyOf = (els: HtmlElement[]) => {
  const body = els.find((e) => e.tag === "body");
  if (!body) return els.filter((e) => !["html", "head", "meta", "title", "link", "base", "script", "style"].includes(e.tag));
  const inBody = (e: HtmlElement) => {
    for (let c: HtmlElement | null = e; c; c = c.parent) if (c === body) return true;
    return false;
  };
  return els.filter((e) => e !== body && inBody(e));
};

export interface IdReport {
  ids: { id: string; n: number }[];
  duplicates: string[];
  invalid: string[];
  /** Pressable elements with no data-ui-id (not in a repeated copy, not data-ui-ignore). */
  missing: HtmlElement[];
  ignored: { n: number; reason: string }[];
}

export function reportIds(html: string): IdReport {
  const els = bodyOf(parseHtml(html));
  const ids = els.filter((e) => e.attrs.has("data-ui-id")).map((e) => ({ id: e.attrs.get("data-ui-id") ?? "", n: e.n }));
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { id } of ids) (seen.has(id) ? duplicates : seen).add(id);
  return {
    ids,
    duplicates: [...duplicates],
    invalid: ids.filter(({ id }) => !UI_ID.test(id)).map(({ id }) => id),
    missing: els.filter((e) => isInteractive(e) && !e.attrs.has("data-ui-id") && !e.attrs.has("data-ui-ignore") && !inRepeatCopy(e)),
    ignored: els.filter((e) => e.attrs.has("data-ui-ignore")).map((e) => ({ n: e.n, reason: e.attrs.get("data-ui-ignore") ?? "" })),
  };
}

/** One line that lets a person find the element: `#12 <button class="btn"> "運転開始"`. */
export function describe(el: HtmlElement): string {
  const cls = classesOf(el);
  const attrs = STABLE_ATTRS.filter((a) => el.attrs.has(a) && a !== "type").map((a) => ` ${a}="${el.attrs.get(a)}"`);
  const text = el.text ? ` "${el.text.length > 40 ? `${el.text.slice(0, 40)}…` : el.text}"` : "";
  return `#${el.n} <${el.tag}${cls.length ? ` class="${cls.join(" ")}"` : ""}${attrs.join("")}>${text}`;
}

/** Adds attributes to start tags without touching anything else. Edits name elements by `n`. */
export function spliceAttributes(html: string, edits: { el: HtmlElement; name: string; value: string }[]): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  let out = html;
  for (const e of [...edits].sort((a, b) => b.el.insertAt - a.el.insertAt)) out = `${out.slice(0, e.el.insertAt)} ${e.name}="${esc(e.value)}"${out.slice(e.el.insertAt)}`;
  return out;
}

// --- The locator map --------------------------------------------------------

export interface Locator {
  tag: string;
  text: string;
  classes: string[];
  attrs: Record<string, string>;
  /** The parent's tag and classes, and the start of its text. */
  parent: string;
  parentText: string;
  /** Position among the elements with the same tag and classes, and how many there are. */
  nth: number;
  count: number;
}

export interface IdMap {
  version: 1;
  html: string;
  ids: Record<string, Locator>;
  ignore: (Locator & { reason: string })[];
}

const short = (s: string, n = 60) => (s.length > n ? s.slice(0, n).trim() : s);

function locate(el: HtmlElement, all: HtmlElement[]): Locator {
  const attrs: Record<string, string> = {};
  for (const a of STABLE_ATTRS) if (el.attrs.has(a)) attrs[a] = el.attrs.get(a) ?? "";
  const sig = signature(el);
  const same = all.filter((e) => signature(e) === sig);
  return {
    tag: el.tag,
    text: short(el.text, 80),
    classes: classesOf(el),
    attrs,
    parent: el.parent ? signature(el.parent) : "",
    parentText: el.parent ? short(el.parent.text) : "",
    nth: same.indexOf(el),
    count: same.length,
  };
}

/** The locator map of every element that carries data-ui-id or data-ui-ignore. */
export function recordMap(html: string, htmlName: string): IdMap {
  const all = bodyOf(parseHtml(html));
  const map: IdMap = { version: 1, html: htmlName, ids: {}, ignore: [] };
  for (const el of all) {
    const id = el.attrs.get("data-ui-id");
    if (id !== undefined && !(id in map.ids)) map.ids[id] = locate(el, all);
    const reason = el.attrs.get("data-ui-ignore");
    if (reason !== undefined) map.ignore.push({ ...locate(el, all), reason });
  }
  return map;
}

export function readMap(raw: unknown): IdMap | string {
  if (!isObj(raw) || !isObj(raw.ids)) return "the map needs an `ids:` map (write it with --record)";
  const loc = (v: unknown): Locator | null => {
    if (!isObj(v) || typeof v.tag !== "string") return null;
    const attrs: Record<string, string> = {};
    if (isObj(v.attrs)) for (const [k, x] of Object.entries(v.attrs)) attrs[k] = String(x);
    return {
      tag: v.tag.toLowerCase(),
      text: typeof v.text === "string" ? normalize(v.text) : "",
      classes: Array.isArray(v.classes) ? v.classes.map(String) : [],
      attrs,
      parent: typeof v.parent === "string" ? v.parent : "",
      parentText: typeof v.parentText === "string" ? normalize(v.parentText) : "",
      nth: typeof v.nth === "number" ? v.nth : -1,
      count: typeof v.count === "number" ? v.count : -1,
    };
  };
  const map: IdMap = { version: 1, html: typeof raw.html === "string" ? raw.html : "", ids: {}, ignore: [] };
  for (const [id, v] of Object.entries(raw.ids)) {
    const l = loc(v);
    if (!l) return `ids.${id} needs at least a tag`;
    map.ids[id] = l;
  }
  for (const [i, v] of (Array.isArray(raw.ignore) ? raw.ignore : []).entries()) {
    const l = loc(v);
    if (!l) return `ignore[${i}] needs at least a tag`;
    map.ignore.push({ ...l, reason: isObj(v) && typeof v.reason === "string" ? v.reason : "" });
  }
  return map;
}

/** How well an element matches a recorded locator; -1 when it cannot be the same element. */
export function score(loc: Locator, now: Locator): number {
  if (loc.tag !== now.tag) return -1;
  let s = 0;
  if (loc.text && now.text) {
    // A container's text holds its children's, so it changes with any of them: only a short text counts against a match.
    const long = Math.min(loc.text.length, now.text.length) > 40;
    s += loc.text === now.text ? 5 : loc.text.includes(now.text) || now.text.includes(loc.text) ? 2 : long ? 0 : -1;
  } else if (!loc.text && !now.text) s += 1;
  const a = new Set(loc.classes);
  const b = new Set(now.classes);
  const union = new Set([...a, ...b]).size;
  if (union) s += (3 * [...a].filter((c) => b.has(c)).length) / union;
  for (const k of new Set([...Object.keys(loc.attrs), ...Object.keys(now.attrs)])) {
    if (loc.attrs[k] === undefined || now.attrs[k] === undefined) continue;
    s += loc.attrs[k] === now.attrs[k] ? (STRONG_ATTRS.has(k) ? 3 : 1) : -1;
  }
  if (loc.parentText && now.parentText) s += loc.parentText === now.parentText ? 2 : loc.parentText.includes(now.parentText) || now.parentText.includes(loc.parentText) ? 1 : 0;
  if (loc.parent && loc.parent === now.parent) s += 0.5;
  // Position alone never settles a choice: a copied panel puts the same element at the same place twice.
  if (loc.nth >= 0 && loc.nth === now.nth) s += 0.5;
  if (loc.count === 1 && now.count === 1) s += 2;
  return s;
}

/** The score an element needs before an id is put on it. */
export const MIN_SCORE = 4;
/** Two candidates closer than this are ambiguous. */
export const MARGIN = 1;

export interface ApplyResult {
  html: string;
  attached: { id: string; n: number; score: number }[];
  kept: string[];
  /** The id is on another element already, or the matched element carries another id. */
  conflicts: { id: string; message: string }[];
  ambiguous: { id: string; candidates: string[] }[];
  /** The best match has other text: possibly a renamed element, possibly a new one. A person confirms it with --assign / --ignore. */
  unsure: { id: string; n: number; element: string; was: string; now: string; ignore: boolean }[];
  notFound: string[];
  ignored: number;
  /** Pressable elements still without an id after the apply. */
  missing: HtmlElement[];
}

/** Re-attaches the ids (and data-ui-ignore marks) of a map to an HTML that lost them. */
export function applyMap(html: string, map: IdMap): ApplyResult {
  const all = bodyOf(parseHtml(html));
  const result: ApplyResult = { html, attached: [], kept: [], conflicts: [], ambiguous: [], unsure: [], notFound: [], ignored: 0, missing: [] };
  const taken = new Set<HtmlElement>();
  const present = new Map<string, HtmlElement>();
  for (const el of all) {
    const id = el.attrs.get("data-ui-id");
    if (id !== undefined) {
      present.set(id, el);
      taken.add(el);
    }
    if (el.attrs.has("data-ui-ignore")) taken.add(el);
  }
  const edits: { el: HtmlElement; name: string; value: string }[] = [];
  const now = new Map(all.map((el) => [el, locate(el, all)]));
  type Want = { id: string | null; loc: Locator; reason?: string };
  const wants: Want[] = [...Object.entries(map.ids).map(([id, loc]) => ({ id, loc })), ...map.ignore.map((loc) => ({ id: null, loc, reason: loc.reason }))];
  const pending: { want: Want; ranked: { el: HtmlElement; s: number }[] }[] = [];
  for (const want of wants) {
    if (want.id && present.has(want.id)) {
      result.kept.push(want.id);
      continue;
    }
    const ranked = all
      .map((el) => ({ el, s: score(want.loc, now.get(el) as Locator) }))
      .filter((x) => x.s >= MIN_SCORE)
      .sort((x, y) => y.s - x.s || x.el.n - y.el.n);
    pending.push({ want, ranked });
  }
  // Best matches first, so a clear match is not taken by a weaker one.
  pending.sort((x, y) => (y.ranked[0]?.s ?? -1) - (x.ranked[0]?.s ?? -1));
  for (const { want, ranked } of pending) {
    const label = want.id ?? `ignore "${want.loc.text || want.loc.tag}"`;
    const best = ranked[0];
    if (want.id && best?.el.attrs.has("data-ui-id")) {
      result.conflicts.push({ id: want.id, message: `the best match ${describe(best.el)} already carries data-ui-id="${best.el.attrs.get("data-ui-id")}"` });
      continue;
    }
    const free = ranked.filter((x) => !taken.has(x.el));
    if (free.length === 0) {
      if (want.id) {
        const blocked = ranked.find((x) => x.el.attrs.has("data-ui-id"));
        if (blocked) result.conflicts.push({ id: want.id, message: `the best match ${describe(blocked.el)} already carries data-ui-id="${blocked.el.attrs.get("data-ui-id")}"` });
        else result.notFound.push(want.id);
      }
      continue;
    }
    if (free.length > 1 && free[0].s - free[1].s < MARGIN) {
      result.ambiguous.push({ id: label, candidates: free.slice(0, 3).map((x) => `${describe(x.el)} (score ${x.s.toFixed(1)})`) });
      continue;
    }
    taken.add(free[0].el);
    const was = want.loc.text;
    const now2 = (now.get(free[0].el) as Locator).text;
    // Text that differs is weak evidence (a new "Start test" button holds "Start"); only a long container text may drift.
    if (was !== now2 && Math.min(was.length, now2.length) <= 40) {
      result.unsure.push({ id: label, n: free[0].el.n, element: describe(free[0].el), was, now: now2, ignore: !want.id });
      continue;
    }
    if (want.id) {
      edits.push({ el: free[0].el, name: "data-ui-id", value: want.id });
      result.attached.push({ id: want.id, n: free[0].el.n, score: Math.round(free[0].s * 10) / 10 });
    } else {
      edits.push({ el: free[0].el, name: "data-ui-ignore", value: want.reason ?? "" });
      result.ignored++;
    }
  }
  result.html = spliceAttributes(html, edits);
  result.attached.sort((a, b) => a.n - b.n);
  result.missing = reportIds(result.html).missing;
  return result;
}

/** The map as YAML, one locator per line so a diff shows what changed. */
export function renderMap(map: IdMap): string {
  const q = (s: string) => JSON.stringify(s);
  const loc = (l: Locator) =>
    `{ tag: ${l.tag}, text: ${q(l.text)}, classes: [${l.classes.map(q).join(", ")}], attrs: {${Object.entries(l.attrs)
      .map(([k, v]) => ` ${q(k)}: ${q(v)}`)
      .join(",")}${Object.keys(l.attrs).length ? " " : ""}}, parent: ${q(l.parent)}, parentText: ${q(l.parentText)}, nth: ${l.nth}, count: ${l.count} }`;
  const lines = [
    "# data-ui-id の手がかり（aidlc angular-ui-ids --record が書く。手で直さない）。",
    "# デザイナーが HTML を差し替えたら: aidlc angular-ui-ids <新しい html> --apply <このファイル> --write",
    "version: 1",
    `html: ${q(map.html)}`,
    "ids:",
    ...Object.entries(map.ids).map(([id, l]) => `  ${id}: ${loc(l)}`),
  ];
  if (map.ignore.length) lines.push("ignore:", ...map.ignore.map((l) => `  - ${loc(l).replace(/ }$/, `, reason: ${q(l.reason)} }`)}`));
  else lines.push("ignore: []");
  return `${lines.join("\n")}\n`;
}
