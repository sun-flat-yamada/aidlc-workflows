// The angular plugin's own content validation and sensor behaviour.
//
// It imports tests/harness/plugin-kit.ts and the dist/ trees by relative path,
// so it runs only inside this checkout (the integration tier discovers it).
//
// Run: bun test plugins/angular/tests/plugin.test.ts

import {
  NATIVE_FIXTURE_SETUP_TIMEOUT_MS,
  NATIVE_STARTUP_TIMEOUT_MS,
  remainingOperationTimeoutMs,
} from "../../../tests/harness/test-budget.ts";
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePluginContent, walkMarkdownFiles } from "../../../tests/harness/plugin-kit.ts";
import { evaluate } from "../tools/aidlc-sensor-angular-acceptance-gate.ts";
import { scanProject } from "../tools/aidlc-sensor-angular-test-integrity.ts";
import { bridgeEntry, bridgeNodeFits, codexTable, configTarget, currentEntry, harnessNameOf, isPluginEntry, serverEntry, supportsMcp } from "../tools/angular-mcp-config.ts";
import { bridgeEnv, localCliEntry, npxScript } from "../tools/angular-mcp-bridge.ts";
import { inspect, minVersion, pinFits, recommendNode, satisfies } from "../tools/angular-env-lib.ts";
import { deflateRawSync } from "node:zlib";
import { checkBindings, extractBindingsYaml, loadBindings, operationsOf, parseYaml, propertiesOf, requestMatches, requiredOf } from "../tools/angular-bindings-lib.ts";
import { applyMap, readMap, recordMap, reportIds } from "../tools/angular-ui-ids-lib.ts";
import { coverageFindings, generatePerspectives, matchCases, matchSpecs } from "../tools/angular-binding-tests-lib.ts";
import {
  hashCases,
  parseCsv,
  parseMarkdownDocument,
  parseMarkdownTables,
  parseSheets,
  parseStructured,
} from "../tools/angular-cases-lib.ts";
import { readXlsx } from "../tools/angular-xlsx.ts";
import { run as runBindingsSensor } from "../tools/aidlc-sensor-angular-ui-bindings.ts";
import { checkDevice, renderDeviceMatrix } from "../tools/angular-device-lib.ts";
import { globToRegExp, parseBoundaries } from "../tools/angular-boundary-lib.ts";
import { scanAngular } from "../tools/angular-as-is-lib.ts";
import { checkOpenApi, renderReview, reviewMarks } from "../tools/angular-openapi-lib.ts";

setDefaultTimeout(NATIVE_FIXTURE_SETUP_TIMEOUT_MS);

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(HERE, "..");
const REPO_ROOT = join(PLUGIN_ROOT, "..", "..");
const CLAUDE_DIST = join(REPO_ROOT, "dist", "claude", ".claude");
const MEMORY_DIST = join(REPO_ROOT, "dist", "claude", "aidlc");
const PLUGIN_DIST = join(REPO_ROOT, "dist", "plugins", "angular", "claude");

const SENSOR_TOOLS = [
  "aidlc-sensor-angular-test-integrity.ts",
  "aidlc-sensor-angular-acceptance-gate.ts",
  "aidlc-sensor-angular-ui-bindings.ts",
];

// A minimal .xlsx: deflated ZIP entries (CRC left 0; the reader does not check it).
function zip(entries: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, "utf-8");
    const data = deflateRawSync(Buffer.from(text, "utf-8"));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(Buffer.byteLength(text), 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(Buffer.byteLength(text), 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

/**
 * A Playwright JSON report (`--reporter=json`) in which each case's test passed and
 * annotated every expected value it confirmed; `drop` leaves annotations out.
 */
function playwrightReport(cases: { id: string; expectedUi?: unknown[]; expectedCss?: unknown[]; expectedApi?: unknown[] }[], drop: string[] = []) {
  const specs = cases.map((c) => {
    const keys = (["ui", "css", "api"] as const).flatMap((k) => ((k === "ui" ? c.expectedUi : k === "css" ? c.expectedCss : c.expectedApi) ?? []).map((_, i) => `${c.id}:${k}:${i}`));
    const annotations = keys.filter((k) => !drop.includes(k)).map((description) => ({ type: "aidlc-verified", description }));
    return { title: `[${c.id}] t`, tests: [{ status: "expected", expectedStatus: "passed", annotations: [], results: [{ status: "passed", annotations }] }] };
  });
  return { config: {}, suites: [{ title: "e2e/a.spec.ts", specs: [], suites: [{ title: "screen", specs, suites: [] }] }] };
}

const SAMPLE_XLSX = () =>
  zip({
    "xl/workbook.xml":
      '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Cases" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml":
      '<sst><si><t>テストID</t></si><si><t>大項目</t></si><si><r><t>操作</t></r><r><t>手順</t></r><rPh sb="0" eb="2"><t>ソウサ</t></rPh></si>' +
      '<si><t>期待画面表示</t></si><si><t>期待APIリクエスト</t></si><si><t>保存</t></si>' +
      '<si><t xml:space="preserve">1. @ip-address に 192.168.0.20 を入力\n2. @save-button を押す</t></si>' +
      '<si><t>@status-message に「保存しました」</t></si><si><t>PUT /api/v1/network/ipv4 {"address":"192.168.0.20"}</t></si></sst>',
    "xl/worksheets/sheet1.xml":
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c></row>' +
      '<row r="2"><c r="A2" t="inlineStr"><is><t>ST-1</t></is></c><c r="B2" t="s"><v>5</v></c><c r="C2" t="s"><v>6</v></c><c r="D2" t="s"><v>7</v></c><c r="E2" t="s"><v>8</v></c></row>' +
      '<row r="3"><c r="A3" t="str"><f>"ST-"&amp;2</f><v>ST-2</v></c><c r="C3" t="inlineStr"><is><t>1. @save-button を押す</t></is></c><c r="D3" t="inlineStr"><is><t>@status-message に「失敗しました」</t></is></c></row>' +
      '</sheetData><mergeCells count="1"><mergeCell ref="B2:B3"/></mergeCells></worksheet>',
  });

describe("angular plugin own content validation", () => {
  test("passes the reusable plugin content validator", () => {
    expect(validatePluginContent(PLUGIN_ROOT)).toEqual([]);
  });

  test("every sensor manifest has its script in tools/", () => {
    for (const tool of SENSOR_TOOLS) expect(existsSync(join(PLUGIN_ROOT, "tools", tool))).toBe(true);
  });
});

describe("angular plugin sensor tools honor the main(argv) contract", () => {
  for (const tool of SENSOR_TOOLS) {
    const toolPath = join(PLUGIN_ROOT, "tools", tool);

    test(`${tool} exports main(argv) and does not run on import`, () => {
      const probe = [
        `const mod = await import(${JSON.stringify(toolPath)});`,
        `if (typeof mod.main !== "function") { console.error("no-main"); process.exit(3); }`,
        `console.log("imported");`,
      ].join("\n");
      const result = spawnSync(process.execPath, ["-e", probe, "engine", "--stage", "build-and-test"], {
        timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
        encoding: "utf-8",
      });
      expect(result.status, `${result.stdout ?? ""}${result.stderr ?? ""}`).toBe(0);
      expect(result.stdout).toContain("imported");
      expect(result.stdout).not.toContain('"pass"');
    });

    test(`${tool} passes through a deliverable that is not its trigger`, () => {
      const probe = [
        `const mod = await import(${JSON.stringify(toolPath)});`,
        `mod.main(["--stage", "build-and-test", "--output-path", "/nonexistent/build-instructions.md"]);`,
      ].join("\n");
      const result = spawnSync(process.execPath, ["-e", probe, "engine", "--unknown-engine-flag"], {
        timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
        encoding: "utf-8",
      });
      expect(result.status, `${result.stdout ?? ""}${result.stderr ?? ""}`).toBe(0);
      expect(result.stdout).toContain('"pass":true');
    });
  }
});

describe("angular-test-integrity finds weakened tests", () => {
  let tmp = "";

  beforeAll(() => {
    tmp = mkdtempSync(join(tmpdir(), "aidlc-angular-integrity-"));
    mkdirSync(join(tmp, "src", "app"), { recursive: true });
    mkdirSync(join(tmp, "e2e"), { recursive: true });
    mkdirSync(join(tmp, "node_modules", "lib"), { recursive: true });
    writeFileSync(
      join(tmp, "src", "app", "page.spec.ts"),
      [
        "describe('page', () => {",
        "  it('loads', () => { expect(1).toBe(1); });",
        "  it.skip('saves', () => {});",
        "  xit('polls', () => {});",
        "  // it.only('is a comment', () => {});",
        "  fit('kept on purpose', () => {}); // angular-test-integrity: allow",
        "});",
      ].join("\n"),
    );
    writeFileSync(
      join(tmp, "e2e", "net.spec.ts"),
      [
        "test.only('[ST-1] x', async ({ page }) => {",
        "  await page.waitForTimeout(500);",
        "  await page.click('#a', { force: true });",
        "});",
      ].join("\n"),
    );
    writeFileSync(join(tmp, "node_modules", "lib", "dep.spec.ts"), "it.skip('vendored', () => {});\n");
    // Assertions that cannot fail, from the issue's counter-examples; strings and comments that look like code do not count.
    writeFileSync(
      join(tmp, "e2e", "weak.spec.ts"),
      [
        "test('[ST-DASH-004] start', async ({ page }) => {",
        "  await page.goto('/dashboard');",
        "  try {",
        "    await expect(page.locator('[data-ui-id=\"run-state-badge\"]')).toHaveText('運転中');",
        "  } catch {",
        "    // swallowed",
        "  }",
        "});",
        "test('[ST-DASH-005] caught', async ({ page }) => {",
        "  await expect(page.locator('x')).toBeVisible().catch(() => undefined);",
        "});",
        "test('[ST-DASH-006] never', async ({ page }) => {",
        "  if (false) {",
        "    await expect(page.locator('x')).toHaveText('a');",
        "  }",
        "});",
        "test('[ST-DASH-007] early', async ({ page }) => {",
        "  await page.goto('/');",
        "  return;",
        "  await expect(page.locator('x')).toHaveText('a');",
        "});",
        "test('[ST-DASH-008] nothing', async ({ page }) => {",
        "  await page.goto('/dashboard'); // expect( in a comment",
        "  const s = 'expect(1)';",
        "});",
        "test('[ST-DASH-009] fine', async ({ page }) => {",
        "  try {",
        "    await expect(page.locator('x')).toHaveText('a');",
        "  } catch (e) {",
        "    await page.screenshot({ path: 'fail.png' });",
        "    throw e;",
        "  }",
        "  const items = [1].map((n) => { return n; });",
        "  return expect(page.locator('y')).toBeHidden();",
        "});",
        "it('fine too', fakeAsync(() => { expect(1).toBe(1); }));",
      ].join("\n"),
    );
  });

  afterAll(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  });

  test("reports each weakening line and skips vendored and commented lines; an allow marker does not clear one", () => {
    const result = scanProject(tmp);
    expect(result.scanned_files).toBe(3);
    expect(result.pass).toBe(false);
    const own = result.findings.filter((f) => !f.file.endsWith("weak.spec.ts"));
    expect(own.map((f) => `${f.file}:${f.line}`).sort()).toEqual([
      "e2e/net.spec.ts:1",
      "e2e/net.spec.ts:2",
      "e2e/net.spec.ts:3",
      "src/app/page.spec.ts:3",
      "src/app/page.spec.ts:4",
      "src/app/page.spec.ts:6",
    ]);
    expect(own.find((f) => f.line === 6)?.message).toContain("a marker does not clear it; the person decides at the gate");
  });

  test("reports assertions that cannot fail: swallowed, caught, unreachable, cut off by a return, or absent", () => {
    const weak = scanProject(tmp).findings.filter((f) => f.file === "e2e/weak.spec.ts").map((f) => `${f.line}: ${f.message}`);
    expect(weak).toEqual([
      "3: assertion inside a try whose catch does not rethrow: its failure is swallowed",
      "10: assertion followed by .catch(: its failure is swallowed",
      "13: code behind if (false) never runs",
      "19: return before the assertions: the ones after it never run",
      "22: test with no assertion: it passes whatever the screen does",
    ]);
  });
});

describe("angular-acceptance-gate judges the human-written cases", () => {
  test("passes when every case has a passing test", () => {
    const r = evaluate({
      source: "tests/st.xlsx",
      cases: ["ST-1", "ST-2"],
      tests: [
        { title: "[ST-1] saves", status: "passed" },
        { title: "[ST-2] rejects", status: "passed" },
        { title: "[ST-2] rejects again", status: "passed" },
      ],
      cases_sha256_before: "a",
      cases_sha256_after: "a",
    });
    expect(r).toMatchObject({ pass: true, cases: 2, passed: 2 });
  });

  test("passes with no team cases when the file says so", () => {
    expect(evaluate({ source: "none", cases: [], tests: [] }).pass).toBe(true);
  });

  test("reports a missing, failed, skipped and unknown case and an edited case file", () => {
    const r = evaluate({
      source: "tests/st.xlsx",
      cases: ["ST-1", "ST-2", "ST-3"],
      tests: [
        { title: "[ST-1] saves", status: "failed" },
        { title: "[ST-2] rejects", status: "skipped" },
        { title: "[ST-9] stray", status: "passed" },
      ],
      cases_sha256_before: "a",
      cases_sha256_after: "b",
    });
    expect(r.pass).toBe(false);
    expect(r.passed).toBe(0);
    const messages = r.findings.map((f) => `${f.case ?? "-"}: ${f.message}`).join("\n");
    expect(messages).toContain("ST-1: not every test");
    expect(messages).toContain("ST-2: a test for this case was skipped");
    expect(messages).toContain("ST-3: no test titled");
    expect(messages).toContain("ST-9: test");
    expect(messages).toContain("case file changed");
  });

  test("reports an empty case list that does not say none", () => {
    expect(evaluate({ cases: [], tests: [] }).pass).toBe(false);
  });

  test("reads the results file beside build-and-test-summary.md", () => {
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-gate-"));
    try {
      const summary = join(dir, "build-and-test-summary.md");
      writeFileSync(summary, "# summary\n");
      const tool = join(PLUGIN_ROOT, "tools", "aidlc-sensor-angular-acceptance-gate.ts");
      const run = () =>
        spawnSync(process.execPath, [tool, "--stage", "build-and-test", "--output-path", summary], {
          timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
          encoding: "utf-8",
        });
      const missing = run();
      expect(missing.status).toBe(0);
      expect(missing.stdout).toContain('"pass":false');
      expect(missing.stdout).toContain("is missing");
      writeFileSync(
        join(dir, "angular-acceptance-results.json"),
        JSON.stringify({ source: "x", cases: ["ST-1"], tests: [{ title: "[ST-1] ok", status: "passed" }] }),
      );
      // The agent's own list is not the run: without the runner's report the gate says so.
      expect(run().stdout).toContain("the test statuses come only from angular-acceptance-results.json");
      const report = playwrightReport([{ id: "ST-1" }]);
      writeFileSync(join(dir, "report.json"), JSON.stringify(report));
      writeFileSync(join(dir, "angular-acceptance-results.json"), JSON.stringify({ source: "x", cases: ["ST-1"], report: "report.json", tests: [] }));
      expect(run().stdout).toContain('"pass":true');
      // The report wins over what the agent wrote.
      report.suites[0].suites[0].specs[0].tests[0].results[0].status = "failed";
      report.suites[0].suites[0].specs[0].tests[0].status = "unexpected";
      writeFileSync(join(dir, "report.json"), JSON.stringify(report));
      writeFileSync(
        join(dir, "angular-acceptance-results.json"),
        JSON.stringify({ source: "x", cases: ["ST-1"], report: "report.json", tests: [{ title: "[ST-1] ok", status: "passed" }] }),
      );
      expect(run().stdout).toContain("not every test for this case passed (failed)");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("angular-env adapts to the project's Angular and Node.js versions", () => {
  let dir = "";
  const write = (rel: string, text: string) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  const angular12 = () => {
    write(
      "package.json",
      JSON.stringify({
        dependencies: { "@angular/core": "~12.2.0" },
        devDependencies: { typescript: "~4.3.5", "@angular-devkit/build-angular": "~12.2.18", karma: "~6.3.0" },
      }),
    );
    write(
      "angular.json",
      JSON.stringify({
        defaultProject: "legacy",
        projects: {
          legacy: {
            projectType: "application",
            architect: {
              build: { builder: "@angular-devkit/build-angular:browser" },
              test: { builder: "@angular-devkit/build-angular:karma" },
              e2e: { builder: "@angular-devkit/build-angular:protractor" },
            },
          },
        },
      }),
    );
  };

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "angular-env-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("semver ranges as Angular and npm write them", () => {
    expect(satisfies([14, 21, 3], "^12.14.0 || ^14.15.0")).toBe(true);
    expect(satisfies([16, 20, 0], "^12.14.0 || ^14.15.0")).toBe(false);
    expect(satisfies([12, 13, 0], "^12.14.0 || ^14.15.0")).toBe(false);
    expect(satisfies([14, 0, 0], "^12.14.1 || >=14.0.0")).toBe(true);
    expect(satisfies([22, 1, 0], ">=18.19 <23")).toBe(true);
    expect(satisfies([4, 3, 5], "~4.3.5")).toBe(true);
    expect(satisfies([4, 4, 0], "~4.3.5")).toBe(false);
    expect(satisfies([14, 1, 0], "14.x")).toBe(true);
    expect(minVersion("~12.2.0")).toEqual([12, 2, 0]);
    expect(minVersion("^17.3.1 || ^18.0.0")).toEqual([17, 3, 1]);
  });

  test("a Node pin: a major is judged by its latest release, an LTS codename by its major", () => {
    const range = "^12.14.0 || ^14.15.0";
    expect(pinFits("14", range)).toBe(true);
    expect(pinFits("v14.15.0", range)).toBe(true);
    expect(pinFits("lts/fermium", range)).toBe(true);
    expect(pinFits("16", range)).toBe(false);
    expect(pinFits("lts/*", range)).toBe(null);
    expect(recommendNode(range)).toBe("14");
    expect(recommendNode("^18.13.0 || ^20.9.0")).toBe("20");
  });

  test("Angular 12 without node_modules: table range, Karma flags, Protractor, no lint, old APIs", () => {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    angular12();
    write(".nvmrc", "14\n");
    const env = inspect(dir, { nodeOnPath: () => "v22.11.0" });
    expect(env.angular).toEqual({ version: "12.2.0", major: 12, source: "package.json" });
    expect(env.node.required).toBe("^12.14.0 || ^14.15.0");
    expect(env.node.requiredSource).toBe("Angular compatibility table");
    expect(env.node.pins).toEqual([{ source: ".nvmrc", value: "14", fits: true }]);
    expect(env.node.onPathFits).toBe(false);
    expect(env.node.recommended).toBe("14");
    expect(env.warnings.join("\n")).toContain("ERR_OSSL_EVP_UNSUPPORTED");
    expect(env.warnings.join("\n")).toContain("nvm use");
    expect(env.typescript.fits).toBe(true);
    expect(env.commands.unitWithCoverage).toBe("npx ng test --watch=false --code-coverage");
    expect(env.commands.lint).toBe(null);
    expect(env.tests.e2e).toContain("Protractor");
    expect(env.features.every((f) => !f.available)).toBe(true);
    expect(env.features.find((f) => f.id === "controlFlow")?.use).toContain("*ngIf");
    expect(env.features.find((f) => f.id === "standalone")?.use).toContain("NgModule");
  });

  test("the table wins over the open-topped engines of an installed Angular 12, and a pin outside it is named", () => {
    write("node_modules/@angular/core/package.json", JSON.stringify({ version: "12.2.17", engines: { node: "^12.14.1 || >=14.0.0" } }));
    write(".nvmrc", "10\n");
    const env = inspect(dir, { nodeOnPath: () => "v18.20.0" });
    expect(env.angular).toEqual({ version: "12.2.17", major: 12, source: "installed" });
    expect(env.node.required).toBe("^12.14.0 || ^14.15.0");
    expect(env.node.onPathFits).toBe(false);
    expect(env.warnings.join("\n")).toContain(".nvmrc says Node 10");
    rmSync(join(dir, "node_modules"), { recursive: true, force: true });
  });

  test("a major newer than the table falls back to the installed engines, with a warning", () => {
    write("node_modules/@angular/core/package.json", JSON.stringify({ version: "23.0.1", engines: { node: "^22.22.0 || >=24.0.0" } }));
    const env = inspect(dir, { nodeOnPath: () => "v24.1.0" });
    expect(env.node.required).toBe("^22.22.0 || >=24.0.0");
    expect(env.node.requiredSource).toBe("installed @angular/core engines");
    expect(env.node.onPathFits).toBe(true);
    expect(env.warnings.join("\n")).toContain("newer than the built-in compatibility table");
    rmSync(join(dir, "node_modules"), { recursive: true, force: true });
  });

  test("Angular 17.3 on the unit-test builder: new APIs, --coverage", () => {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    write("package.json", JSON.stringify({ dependencies: { "@angular/core": "^17.3.0" }, devDependencies: { "@playwright/test": "^1.40.0" }, engines: { node: "^20.9.0" } }));
    write(
      "angular.json",
      JSON.stringify({ projects: { app: { projectType: "application", architect: { test: { builder: "@angular/build:unit-test" }, lint: { builder: "@angular-eslint/builder:lint" } } } } }),
    );
    const env = inspect(dir, { nodeOnPath: () => "v20.11.0" });
    expect(env.node.onPathFits).toBe(true);
    expect(env.node.pins[0]).toEqual({ source: "package.json engines.node", value: "^20.9.0", fits: true });
    expect(env.commands.unitWithCoverage).toBe("npx ng test --no-watch --coverage");
    expect(env.commands.lint).toBe("npx ng lint");
    expect(env.tests.e2e).toBe("Playwright");
    expect(env.features.find((f) => f.id === "signals")?.available).toBe(true);
    expect(env.features.find((f) => f.id === "controlFlow")?.available).toBe(true);
    // Developer preview in 16-18: the rules do not ask for takeUntilDestroyed() before 19.0.
    expect(env.features.find((f) => f.id === "takeUntilDestroyed")?.available).toBe(false);
    expect(env.features.find((f) => f.id === "rxjsInterop")?.available).toBe(false);
    expect(env.features.find((f) => f.id === "signalIO")?.available).toBe(false);
    expect(env.features.find((f) => f.id === "standaloneDefault")?.available).toBe(false);
    expect(env.warnings).toEqual([]);
  });

  test("the command prints the summary and exits 1 outside an Angular workspace", () => {
    const tool = join(PLUGIN_ROOT, "tools", "angular-env.ts");
    const run = (project: string, args: string[] = []) =>
      spawnSync(process.execPath, [tool, ...args], {
        timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
        encoding: "utf-8",
        env: { ...process.env, AIDLC_PROJECT_DIR: project },
      });
    const ok = run(dir);
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain("Angular: 17.3.0");
    expect(JSON.parse(run(dir, ["--json"]).stdout).angular.major).toBe(17);
    const empty = mkdtempSync(join(tmpdir(), "angular-env-none-"));
    try {
      expect(run(empty).status).toBe(1);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe("aidlc angular-mcp adds the local Angular CLI MCP server", () => {
  const tool = join(PLUGIN_ROOT, "tools", "angular-mcp.ts");
  const doctor = join(PLUGIN_ROOT, "tools", "angular-doctor.ts");
  let project = "";

  const run = (script: string, args: string[], harness = ".claude", name = "") =>
    spawnSync(process.execPath, [script, ...args], {
      timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
      encoding: "utf-8",
      env: { ...process.env, AIDLC_PROJECT_DIR: project, AIDLC_HARNESS_DIR: harness, AIDLC_HARNESS_NAME: name },
    });

  beforeAll(() => {
    project = mkdtempSync(join(tmpdir(), "aidlc-angular-mcp-"));
  });

  afterAll(() => {
    if (project) rmSync(project, { recursive: true, force: true });
  });

  test("the entry runs the project's own CLI, read-only and offline", () => {
    expect(serverEntry("linux")).toEqual({
      command: "npx",
      args: ["--no-install", "ng", "mcp", "--read-only", "--local-only"],
    });
    expect(serverEntry("win32").command).toBe("cmd");
    expect(serverEntry("win32").args.slice(0, 2)).toEqual(["/c", "npx"]);
    expect(supportsMcp("20.2.0")).toBe(true);
    expect(supportsMcp("22.3.0")).toBe(true);
    expect(supportsMcp("20.1.9")).toBe(false);
    expect(supportsMcp("19.2.0")).toBe(false);
  });

  test("refuses without angular.json or without the installed CLI, changing nothing", () => {
    expect(run(tool, []).status).toBe(1);
    expect(existsSync(join(project, ".mcp.json"))).toBe(false);
    writeFileSync(join(project, "angular.json"), "{}\n");
    const noCli = run(tool, []);
    expect(noCli.status).toBe(1);
    expect(noCli.stdout).toContain("not installed");
    expect(existsSync(join(project, ".mcp.json"))).toBe(false);
  });

  test("adds the server beside existing ones, is idempotent, and removes only its own entry", () => {
    mkdirSync(join(project, "node_modules", "@angular", "cli"), { recursive: true });
    writeFileSync(join(project, "node_modules", "@angular", "cli", "package.json"), JSON.stringify({ version: "22.3.0" }));
    writeFileSync(join(project, ".mcp.json"), JSON.stringify({ mcpServers: { other: { command: "x" } } }));
    const before = run(doctor, []);
    expect(before.stdout).toContain('"label":"Angular CLI MCP server configured","fix"');
    expect(JSON.parse(before.stdout).checks.at(-1).pass).toBe(false);

    expect(run(tool, ["--dry-run"]).stdout).toContain("Would add");
    expect(JSON.parse(readFileSync(join(project, ".mcp.json"), "utf-8")).mcpServers["angular-cli"]).toBeUndefined();

    const added = run(tool, []);
    expect(added.status, added.stdout).toBe(0);
    const config = JSON.parse(readFileSync(join(project, ".mcp.json"), "utf-8"));
    expect(config.mcpServers.other).toEqual({ command: "x" });
    expect(config.mcpServers["angular-cli"]).toEqual(serverEntry());
    expect(run(tool, []).stdout).toContain("already runs");
    expect(JSON.parse(run(doctor, []).stdout).checks.at(-1).pass).toBe(true);

    expect(run(tool, ["--remove"]).status).toBe(0);
    const after = JSON.parse(readFileSync(join(project, ".mcp.json"), "utf-8"));
    expect(after.mcpServers).toEqual({ other: { command: "x" } });
  });

  test("never overwrites an angular-cli entry it did not write", () => {
    writeFileSync(join(project, ".mcp.json"), JSON.stringify({ mcpServers: { "angular-cli": { command: "npx", args: ["-y", "@angular/cli", "mcp"] } } }));
    const result = run(tool, []);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("left as it is");
    expect(JSON.parse(readFileSync(join(project, ".mcp.json"), "utf-8")).mcpServers["angular-cli"].args).toEqual(["-y", "@angular/cli", "mcp"]);
    expect(run(tool, ["--remove"]).status).toBe(1);
  });

  test("writes Codex's TOML and Kiro's settings file, and prints for other hosts", () => {
    rmSync(join(project, ".mcp.json"));
    expect(run(tool, [], ".codex").status).toBe(0);
    const toml = readFileSync(join(project, ".codex", "config.toml"), "utf-8");
    expect(toml).toContain("[mcp_servers.angular-cli]");
    expect(toml).toContain('"--read-only", "--local-only"');
    expect(run(tool, [], ".codex").stdout).toContain("already runs");
    expect(run(tool, ["--remove"], ".codex").status).toBe(0);
    expect(readFileSync(join(project, ".codex", "config.toml"), "utf-8")).not.toContain("angular-cli");

    expect(run(tool, [], ".kiro").status).toBe(0);
    expect(existsSync(join(project, ".kiro", "settings", "mcp.json"))).toBe(true);

    const other = run(tool, [], ".other-host");
    expect(other.status).toBe(0);
    expect(other.stdout).toContain('"angular-cli"');
    expect(other.stdout).toContain("does not edit MCP settings");
  });

  test("on the shared .aidlc directory, writes Copilot CLI's .mcp.json or opencode's opencode.json by the harness name", () => {
    expect(run(tool, [], ".aidlc", "copilot").status).toBe(0);
    expect(JSON.parse(readFileSync(join(project, ".mcp.json"), "utf-8")).mcpServers["angular-cli"]).toEqual(serverEntry());
    expect(existsSync(join(project, "opencode.json"))).toBe(false);
    expect(run(tool, ["--remove"], ".aidlc", "copilot").status).toBe(0);

    mkdirSync(join(project, ".aidlc", "tools", "data"), { recursive: true });
    writeFileSync(join(project, ".aidlc", "tools", "data", "harness.json"), JSON.stringify({ name: "opencode", harnessDir: ".aidlc" }));
    expect(run(tool, [], ".aidlc").status).toBe(0);
    const opencode = JSON.parse(readFileSync(join(project, "opencode.json"), "utf-8"));
    expect(opencode.mcp["angular-cli"]).toEqual({ type: "local", command: [serverEntry().command, ...serverEntry().args] });
    expect(run(tool, [], ".aidlc").stdout).toContain("already runs");
    expect(run(tool, ["--remove"], ".aidlc").status).toBe(0);
    expect(JSON.parse(readFileSync(join(project, "opencode.json"), "utf-8")).mcp["angular-cli"]).toBeUndefined();
  });
});

describe("aidlc angular-mcp --bridge serves projects whose CLI has no ng mcp", () => {
  const tool = join(PLUGIN_ROOT, "tools", "angular-mcp.ts");
  const doctor = join(PLUGIN_ROOT, "tools", "angular-doctor.ts");
  const bridge = join(PLUGIN_ROOT, "tools", "angular-mcp-bridge.ts");
  let project = "";

  const run = (script: string, args: string[], harness = ".claude") =>
    spawnSync(process.execPath, [script, ...args], {
      timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
      encoding: "utf-8",
      env: { ...process.env, AIDLC_PROJECT_DIR: project, AIDLC_HARNESS_DIR: harness },
    });
  const setCli = (version: string) => {
    mkdirSync(join(project, "node_modules", "@angular", "cli"), { recursive: true });
    writeFileSync(join(project, "node_modules", "@angular", "cli", "package.json"), JSON.stringify({ version }));
  };
  const mcpJson = () => JSON.parse(readFileSync(join(project, ".mcp.json"), "utf-8"));

  beforeAll(() => {
    project = mkdtempSync(join(tmpdir(), "aidlc-angular-mcp-bridge-"));
    writeFileSync(join(project, "angular.json"), "{}\n");
  });

  afterAll(() => {
    if (project) rmSync(project, { recursive: true, force: true });
  });

  test("the bridge entry starts the plugin's launcher with a pinned CLI", () => {
    expect(bridgeEntry(".claude", undefined, undefined, "linux")).toEqual({ command: "bun", args: [".claude/tools/angular-mcp-bridge.ts", "--cli", "22.3.0"] });
    const windows = bridgeEntry(".claude", "22.3.0", "C:\\node22\\node.exe", "win32");
    expect(windows.command).toBe("cmd");
    expect(windows.args.slice(0, 3)).toEqual(["/c", "bun", ".claude/tools/angular-mcp-bridge.ts"]);
    expect(isPluginEntry(windows)).toBe(true);
    expect(bridgeEntry(".kiro", "21.2.31", "/opt/node22/bin/node", "linux").args).toEqual([
      ".kiro/tools/angular-mcp-bridge.ts", "--cli", "21.2.31", "--node", "/opt/node22/bin/node",
    ]);
    expect(isPluginEntry(bridgeEntry(".claude"))).toBe(true);
    expect(isPluginEntry(serverEntry("win32"))).toBe(true);
    expect(isPluginEntry({ command: "npx", args: ["-y", "@angular/cli", "mcp"] })).toBe(false);
    expect(bridgeNodeFits("v22.22.3")).toBe(true);
    expect(bridgeNodeFits("v22.12.0")).toBe(false);
    expect(bridgeNodeFits("v24.15.0")).toBe(true);
    expect(bridgeNodeFits("v24.14.9")).toBe(false);
    expect(bridgeNodeFits("v26.0.0")).toBe(true);
    expect(bridgeNodeFits("v16.20.2")).toBe(false);
    expect(bridgeNodeFits("v23.9.0")).toBe(false);
  });

  test("the launcher finds npx beside the node and puts that node first on PATH", () => {
    expect(npxScript("/opt/node22/bin/node", "linux").replace(/\\/g, "/")).toBe("/opt/node22/lib/node_modules/npm/bin/npx-cli.js");
    expect(npxScript("C:/nvm4w/v22/node.exe", "win32").replace(/\\/g, "/")).toBe("C:/nvm4w/v22/node_modules/npm/bin/npx-cli.js");
    const env = bridgeEnv(join("/opt", "node22", "bin", "node"), { Path: "/usr/bin", HOME: "/h" });
    expect(env.Path?.startsWith(join("/opt", "node22", "bin"))).toBe(true);
    expect(env.Path?.endsWith("/usr/bin")).toBe(true);
    expect(env.NG_DISABLE_VERSION_CHECK).toBe("true");
    expect(env.NG_CLI_ANALYTICS).toBe("false");
  });

  test.skipIf(process.platform === "win32")("the launcher refuses a node older than the CLI needs, naming the fix", () => {
    const fake = join(project, "old-node");
    writeFileSync(fake, "#!/bin/sh\necho v16.20.2\n", { mode: 0o755 });
    const result = run(bridge, ["--cli", "22.3.0", "--node", fake]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("v16.20.2");
    expect(result.stderr).toContain("--node");
    expect(run(bridge, ["--cli", "12.2.18"]).stderr).toContain("20.2.0 or later");
  });

  test("an old CLI is refused without --bridge, with the way to bridge it", () => {
    setCli("12.2.18");
    const result = run(tool, []);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("--bridge");
    expect(existsSync(join(project, ".mcp.json"))).toBe(false);
    expect(run(tool, ["--cli", "12.2.18"]).status).toBe(1);
  });

  test("adds the bridge, is idempotent, switches to the project's CLI after an upgrade, and removes", () => {
    const added = run(tool, ["--bridge", "--node", process.execPath]);
    expect(added.status, added.stdout).toBe(0);
    expect(added.stdout).toContain("Added");
    expect(mcpJson().mcpServers["angular-cli"]).toEqual(bridgeEntry(".claude", "22.3.0", process.execPath));
    expect(run(tool, ["--bridge", "--node", process.execPath]).stdout).toContain("already runs");
    const old = JSON.parse(run(doctor, []).stdout).checks;
    expect(old.find((c: { label: string }) => c.label === "Angular CLI MCP server configured").pass).toBe(true);
    expect(old.find((c: { label: string }) => c.label.startsWith("Angular CLI MCP server runs the project's own")).pass).toBe(true);

    setCli("22.3.0");
    const upgraded = JSON.parse(run(doctor, []).stdout).checks;
    expect(upgraded.find((c: { label: string }) => c.label.startsWith("Angular CLI MCP server runs the project's own")).pass).toBe(false);
    const switched = run(tool, []);
    expect(switched.status, switched.stdout).toBe(0);
    expect(switched.stdout).toContain("Replaced");
    expect(mcpJson().mcpServers["angular-cli"]).toEqual(serverEntry());

    expect(run(tool, ["--remove"]).status).toBe(0);
    expect(mcpJson().mcpServers["angular-cli"]).toBeUndefined();
  });

  test("keeps Codex's TOML in step across bridge, switch and removal", () => {
    setCli("12.2.18");
    mkdirSync(join(project, ".codex"), { recursive: true });
    writeFileSync(join(project, ".codex", "config.toml"), 'model = "x"\n\n[mcp_servers.other]\ncommand = "y"\n');
    expect(run(tool, ["--bridge"], ".codex").status).toBe(0);
    const toml = () => readFileSync(join(project, ".codex", "config.toml"), "utf-8");
    expect(toml()).toContain('".codex/tools/angular-mcp-bridge.ts", "--cli", "22.3.0"]');
    expect(run(tool, ["--bridge"], ".codex").stdout).toContain("already runs");
    setCli("22.3.0");
    expect(run(tool, [], ".codex").stdout).toContain("Replaced");
    expect(toml()).not.toContain("angular-mcp-bridge");
    expect(toml().match(/\[mcp_servers\.angular-cli\]/g)?.length).toBe(1);
    expect(run(tool, ["--remove"], ".codex").status).toBe(0);
    expect(toml()).not.toContain("angular-cli");
    expect(toml()).toContain("[mcp_servers.other]");
  });
});

describe("angular-cases reads xlsx, CSV and Markdown alike", () => {
  test("reads shared, rich, phonetic, inline, formula and merged cells", () => {
    const [sheet] = readXlsx(SAMPLE_XLSX());
    expect(sheet.name).toBe("Cases");
    expect(sheet.rows[0]).toEqual(["テストID", "大項目", "操作手順", "期待画面表示", "期待APIリクエスト"]);
    expect(sheet.rows[2][0]).toBe("ST-2");
    expect(sheet.rows[2][1]).toBe("保存");
  });

  test("parses cases with Japanese headers, steps, expectations and ui refs", () => {
    const { cases, warnings } = parseSheets(readXlsx(SAMPLE_XLSX()));
    expect(warnings).toEqual([]);
    expect(cases.map((c) => c.id)).toEqual(["ST-1", "ST-2"]);
    expect(cases[0].steps).toEqual([
      { no: 1, action: "@ip-address に 192.168.0.20 を入力" },
      { no: 2, action: "@save-button を押す" },
    ]);
    expect(cases[0].expectedApi[0]).toMatchObject({ method: "PUT", path: "/api/v1/network/ipv4", body: { address: "192.168.0.20" } });
    expect(cases[0].uiRefs).toEqual(["ip-address", "save-button", "status-message"]);
    expect(cases[1].category).toBe("保存");
  });

  test("a CSV and a Markdown table with the same cells give the same cases", () => {
    const strip = (cs: ReturnType<typeof parseSheets>["cases"]) => cs.map(({ sheet: _s, ...rest }) => rest);
    const fromXlsx = strip(parseSheets(readXlsx(SAMPLE_XLSX())).cases);
    const csv = 'テストID,大項目,操作手順,期待画面表示,期待APIリクエスト\nST-1,保存,"1. @ip-address に 192.168.0.20 を入力\n2. @save-button を押す",@status-message に「保存しました」,"PUT /api/v1/network/ipv4 {""address"":""192.168.0.20""}"\nST-2,,1. @save-button を押す,@status-message に「失敗しました」,\n';
    expect(strip(parseSheets([parseCsv(csv)]).cases)).toEqual(fromXlsx);
    const md = [
      "| テストID | 大項目 | 操作手順 | 期待画面表示 | 期待APIリクエスト |",
      "| --- | --- | --- | --- | --- |",
      '| ST-1 | 保存 | 1. @ip-address に 192.168.0.20 を入力<br>2. @save-button を押す | @status-message に「保存しました」 | PUT /api/v1/network/ipv4 {"address":"192.168.0.20"} |',
      "| ST-2 | | 1. @save-button を押す | @status-message に「失敗しました」 | |",
    ].join("\n");
    expect(strip(parseSheets([parseMarkdownTables(md)]).cases)).toEqual(fromXlsx);
  });

  test("the command writes the case file with source and case hashes, and the gate checks them", () => {
    const project = mkdtempSync(join(tmpdir(), "aidlc-angular-cases-"));
    try {
      writeFileSync(join(project, "cases.xlsx"), SAMPLE_XLSX());
      const out = join(project, "intents", "i1", "construction", "build-and-test");
      const env = { ...process.env, AIDLC_PROJECT_DIR: project };
      const opts = { timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS), encoding: "utf-8" as const, env };
      const conv = spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "angular-cases.ts"), "cases.xlsx", "--out", out], opts);
      expect(conv.status, conv.stdout + conv.stderr).toBe(0);
      const file = JSON.parse(readFileSync(join(out, "angular-acceptance-cases.json"), "utf-8"));
      expect(file.cases).toHaveLength(2);
      expect(file.casesSha256).toBe(hashCases(file.cases));
      expect(file.sources[0].file).toBe("cases.xlsx");
      expect(existsSync(join(out, "angular-acceptance-cases.md"))).toBe(true);

      const summary = join(out, "build-and-test-summary.md");
      writeFileSync(summary, "# summary\n");
      writeFileSync(join(out, "report.json"), JSON.stringify(playwrightReport(file.cases)));
      writeFileSync(join(out, "angular-acceptance-results.json"), JSON.stringify({ report: "report.json", tests: [] }));
      const gate = () =>
        JSON.parse(
          spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "aidlc-sensor-angular-acceptance-gate.ts"), "--output-path", summary], opts).stdout,
        );
      expect(gate()).toMatchObject({ pass: true, cases: 2, passed: 2 });

      // A passing test that never confirmed an expected value (asserted nothing, or swallowed the failure).
      expect(file.cases[0].expectedUi.length).toBeGreaterThan(0);
      writeFileSync(join(out, "report.json"), JSON.stringify(playwrightReport(file.cases, ["ST-1:ui:0"])));
      const unverified = gate();
      expect(unverified.pass).toBe(false);
      expect(JSON.stringify(unverified.findings)).toContain("never confirmed during the run (no aidlc-verified annotation): ui:0");
      writeFileSync(join(out, "report.json"), JSON.stringify(playwrightReport(file.cases)));

      // A UI Bindings table that lacks one of the cases' ui-ids.
      const fd = join(project, "intents", "i1", "construction", "u1", "functional-design");
      mkdirSync(fd, { recursive: true });
      writeFileSync(
        join(fd, "frontend-components.md"),
        "## UI Bindings\n\n```yaml\nscreens:\n  net:\n    route: /net\n    states: [editing]\n    initial: editing\n    elements:\n      ip-address: { kind: input, bind: body.address }\n      save-button: { kind: button, on: { press: { transition: editing } } }\n```\n",
      );
      const unknownRef = gate();
      expect(unknownRef.pass).toBe(false);
      expect(JSON.stringify(unknownRef.findings)).toContain("@status-message is not a ui-id");

      rmSync(join(fd, "frontend-components.md"));
      file.cases[0].expectedUi = ["anything"];
      writeFileSync(join(out, "angular-acceptance-cases.json"), JSON.stringify(file));
      expect(JSON.stringify(gate().findings)).toContain("cases edited after conversion");

      file.casesSha256 = hashCases(file.cases);
      writeFileSync(join(out, "angular-acceptance-cases.json"), JSON.stringify(file));
      writeFileSync(join(project, "cases.xlsx"), "changed");
      expect(JSON.stringify(gate().findings)).toContain("changed since it was converted");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });

  test("refuses a file that is not an xlsx, CSV or Markdown table", () => {
    const project = mkdtempSync(join(tmpdir(), "aidlc-angular-cases-bad-"));
    try {
      writeFileSync(join(project, "cases.xlsx"), "not a zip");
      const r = spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "angular-cases.ts"), "cases.xlsx"], {
        timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
        encoding: "utf-8",
        env: { ...process.env, AIDLC_PROJECT_DIR: project },
      });
      expect(r.status).toBe(1);
      expect(r.stdout).toContain("not a ZIP file");
      expect(existsSync(join(project, "angular-acceptance-cases.json"))).toBe(false);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});

// The same test-first cases (perspective -> conditions -> items) in each form a team may write them.
const TEST_FIRST_MD = [
  "# 受け入れ試験仕様",
  "",
  "要件: FR1",
  "",
  "## 観点: 入力値の境界",
  "要求ID: FR1-2, AC1.2.1",
  "優先度: 高",
  "",
  "### 条件",
  "- 管理者でログインしている",
  "- C-01: DHCP が無効",
  "- C-02: DHCP が有効",
  "",
  "### ST-001 正しいアドレスを保存できる",
  "- 条件: C-01",
  "- 手順:",
  "  1. @ip-address に 192.168.0.20 を入力",
  "  2. @save-button を押す",
  "- 期待結果:",
  "  - @status-message に「保存しました」",
  '- 期待APIリクエスト: PUT /api/v1/network/ipv4 {"address":"192.168.0.20"}',
  "",
  "## 観点2 画面の初期表示",
  "",
  "| テストID | 条件 | 期待結果 |",
  "| --- | --- | --- |",
  "| ST-010 | 初回起動 | @ip-address が空欄 |",
  "",
].join("\n");

const TEST_FIRST_YAML = [
  "requirements: [FR1]",
  "perspectives:",
  "  - title: 入力値の境界",
  "    requirements: [FR1-2, AC1.2.1]",
  "    priority: 高",
  "    conditions:",
  "      - text: 管理者でログインしている",
  "      - { id: C-01, text: DHCP が無効 }",
  "      - { id: C-02, text: DHCP が有効 }",
  "    items:",
  "      - id: ST-001",
  "        title: 正しいアドレスを保存できる",
  "        conditions: [C-01]",
  "        steps: ['@ip-address に 192.168.0.20 を入力', '@save-button を押す']",
  "        expected: ['@status-message に「保存しました」']",
  "        expectedApi:",
  "          - { method: PUT, path: /api/v1/network/ipv4, body: { address: 192.168.0.20 } }",
  "  - 観点: 観点2 画面の初期表示",
  "    条件:",
  "      - 条件: 初回起動",
  "        項目:",
  "          - { テストID: ST-010, 期待結果: '@ip-address が空欄' }",
  "",
].join("\n");

describe("angular-cases reads test-first perspectives, conditions and items in any form", () => {
  const strip = (cs: ReturnType<typeof parseSheets>["cases"]) => cs.map(({ sheet: _s, row: _r, ...rest }) => rest);

  test("a Markdown document, YAML and JSON give the same cases, with inherited and referenced conditions", () => {
    const md = parseMarkdownDocument(TEST_FIRST_MD, "cases.md");
    const yaml = parseStructured(Bun.YAML.parse(TEST_FIRST_YAML), "cases.yaml");
    const json = parseStructured(JSON.parse(JSON.stringify(Bun.YAML.parse(TEST_FIRST_YAML))), "cases.json");
    expect(md.cases.map((c) => c.id)).toEqual(["ST-001", "ST-010"]);
    expect(strip(yaml.cases)).toEqual(strip(md.cases));
    expect(strip(json.cases)).toEqual(strip(md.cases));
    const [first, second] = md.cases;
    expect(first).toMatchObject({
      perspective: "入力値の境界",
      priority: "高",
      title: "正しいアドレスを保存できる",
      conditions: ["管理者でログインしている", "C-01: DHCP が無効"],
      requirements: ["FR1", "FR1-2", "AC1.2.1"],
      expectedUi: ["@status-message に「保存しました」"],
      uiRefs: ["ip-address", "save-button", "status-message"],
    });
    expect(first.steps.map((s) => s.action)).toEqual(["@ip-address に 192.168.0.20 を入力", "@save-button を押す"]);
    expect(first.expectedApi[0]).toMatchObject({ method: "PUT", path: "/api/v1/network/ipv4", body: { address: "192.168.0.20" } });
    expect(second).toMatchObject({ perspective: "観点2 画面の初期表示", conditions: ["初回起動"], requirements: ["FR1"], steps: [] });
    expect(md.cases[0].row).toBe(14);
    expect(md.cases[1].row).toBe(27);
    // C-02 is defined but no item tests it; ST-010 has no steps yet.
    for (const r of [md, yaml]) {
      expect(r.warnings.some((w) => w.includes('condition "C-02" is not used'))).toBe(true);
      expect(r.warnings).toContain("ST-010: no steps");
    }
  });

  test("a flat list with Japanese keys, a plain-text file and a perspective with no items", () => {
    const flat = parseStructured(
      [{ テストID: "TC-1", 観点: "境界", 条件: "上限値", 操作手順: ["1. @a を押す"], 期待結果: "@b に 10" }],
      "flat.json",
    );
    expect(flat.cases[0]).toMatchObject({ id: "TC-1", perspective: "境界", conditions: ["上限値"], expectedUi: ["@b に 10"] });
    const txt = parseMarkdownDocument(
      ["観点: 境界", "テストID: TC-1", "条件: 上限値", "操作手順:", "1. @a を押す", "期待結果: @b に 10", "", "観点: 権限"].join("\n"),
      "cases.txt",
    );
    expect(strip(txt.cases)).toEqual(strip(flat.cases));
    expect(txt.warnings).toContain('line 8: perspective "権限" has no test items');
    expect(parseStructured({ perspectives: [{ title: "空" }] }, "x.json").warnings).toContain('.perspectives[0]: perspective "空" has no test items');
    // Headings that only look like a test ID are not items.
    const noise = parseMarkdownDocument("## UI-Bindings\n## E2E-1 notes only\n### ST-1 a\n- 期待結果: x\n", "n.md");
    expect(noise.cases.map((c) => c.id)).toEqual(["ST-1"]);
    expect(noise.warnings).toContain('line 2: "E2E-1" has no test fields under it - not read as a test item');
  });

  test("a table of test-first items needs no steps column, and a plain table keeps its hash", () => {
    const csv = "項番,観点,条件,期待結果,要求ID\nTC-1,境界,上限値,@b に 10,FR1\nTC-2,,下限値,@b に 0,FR1\n";
    const { cases } = parseSheets([parseCsv(csv)]);
    expect(cases.map((c) => [c.id, c.perspective, c.conditions, c.requirements])).toEqual([
      ["TC-1", "境界", ["上限値"], ["FR1"]],
      ["TC-2", "境界", ["下限値"], ["FR1"]],
    ]);
    // Without those columns the case has no perspective / conditions / requirements keys, so its hash is unchanged.
    const plain = parseSheets(readXlsx(SAMPLE_XLSX())).cases[0];
    expect(Object.keys(plain)).not.toContain("perspective");
    expect(Object.keys(plain)).not.toContain("conditions");
    expect(Object.keys(plain)).not.toContain("requirements");
  });

  test("the command converts YAML and a Markdown document, and the gate checks them", () => {
    const project = mkdtempSync(join(tmpdir(), "aidlc-angular-cases-tf-"));
    try {
      writeFileSync(join(project, "cases.yaml"), TEST_FIRST_YAML);
      writeFileSync(join(project, "cases.md"), TEST_FIRST_MD.replaceAll("ST-0", "MD-0"));
      writeFileSync(join(project, "bad.json"), "{ not json");
      const out = join(project, "intents", "i1", "construction", "build-and-test");
      const opts = { timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS), encoding: "utf-8" as const, env: { ...process.env, AIDLC_PROJECT_DIR: project } };
      const tool = join(PLUGIN_ROOT, "tools", "angular-cases.ts");
      const conv = spawnSync(process.execPath, [tool, "cases.yaml", "cases.md", "--out", out], opts);
      expect(conv.status, conv.stdout + conv.stderr).toBe(0);
      expect(conv.stdout).toContain("4 case(s) from 2 file(s)");
      const file = JSON.parse(readFileSync(join(out, "angular-acceptance-cases.json"), "utf-8"));
      expect(file.sources.map((s: { file: string }) => s.file)).toEqual(["cases.yaml", "cases.md"]);
      expect(file.casesSha256).toBe(hashCases(file.cases));
      expect(readFileSync(join(out, "angular-acceptance-cases.md"), "utf-8")).toContain("| ST-001 |  | 入力値の境界 |");

      const summary = join(out, "build-and-test-summary.md");
      writeFileSync(summary, "# summary\n");
      writeFileSync(join(out, "pw.json"), JSON.stringify(playwrightReport(file.cases)));
      writeFileSync(join(out, "angular-acceptance-results.json"), JSON.stringify({ report: "pw.json" }));
      const gate = spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "aidlc-sensor-angular-acceptance-gate.ts"), "--output-path", summary], opts);
      expect(JSON.parse(gate.stdout)).toMatchObject({ pass: true, cases: 4, passed: 4 });

      const bad = spawnSync(process.execPath, [tool, "bad.json", "--out", "x"], opts);
      expect(bad.status).toBe(1);
      expect(bad.stdout).toContain("not valid JSON");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});

describe("angular-ui-bindings checks the table in levels", () => {
  const TABLE = [
    "screens:",
    "  net:",
    "    route: /settings/net",
    "    design: mockups/net.html",
    "    states: [loading, editing, saving]",
    "    initial: loading",
    "    onEnter: { call: getNet, success: { transition: editing }, errors: { default: { transition: editing } } }",
    "    static: [net-page]",
    "    elements:",
    "      address: { kind: input, bind: body.address }",
    "      link: { kind: indicator, source: { call: getNet, poll: 5s, path: $.link } }",
    "      save: { kind: button, on: { press: { call: putNet, request: { address: form.address }, transition: saving, success: { transition: editing }, errors: { validation: { transition: editing }, default: { transition: editing } } } } }",
  ].join("\n");
  const OPENAPI = [
    "openapi: 3.0.3",
    "paths:",
    "  /net:",
    "    get:",
    "      operationId: getNet",
    "      responses:",
    "        '200': { content: { application/json: { schema: { $ref: '#/components/schemas/Net' } } } }",
    "    put:",
    "      operationId: putNet",
    "      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/Net' } } } }",
    "      responses: { '200': { description: ok }, '400': { description: bad } }",
    "components:",
    "  schemas:",
    "    Net: { type: object, required: [address], properties: { address: { type: string }, link: { type: string } } }",
  ].join("\n");
  let project = "";
  let record = "";
  let fd = "";

  beforeAll(() => {
    project = mkdtempSync(join(tmpdir(), "aidlc-angular-bindings-"));
    record = join(project, "aidlc", "spaces", "default", "intents", "i1");
    fd = join(record, "construction", "u1", "functional-design");
    mkdirSync(fd, { recursive: true });
    mkdirSync(join(record, "inception", "contract-design"), { recursive: true });
    mkdirSync(join(project, "mockups"), { recursive: true });
    writeFileSync(join(record, "inception", "contract-design", "contract-summary.md"), `# Contracts\n\n\`\`\`yaml\n${OPENAPI}\n\`\`\`\n`);
    writeFileSync(join(project, "mockups", "net.html"), '<main data-ui-id="net-page"><input data-ui-id="address"><span data-ui-id="link"></span><button data-ui-id="save"></button></main>');
    writeFileSync(join(fd, "functional-spec.md"), "# spec\n");
  });

  afterAll(() => {
    if (project) rmSync(project, { recursive: true, force: true });
  });

  const check = (yaml: string) =>
    checkBindings(parseYaml(yaml), { projectDir: project, bindingsFile: join(fd, "frontend-components.md"), recordDir: record }).result;

  test("a consistent table passes all three levels, using the OpenAPI block of contract-summary.md", () => {
    const r = check(TABLE);
    expect(r.findings).toEqual([]);
    expect(r.checked).toEqual(["table", "contract", "design of net"]);
  });

  test("reports bad states, unknown operations and fields, missing ui-ids and stray mock-up ids", () => {
    const bad = TABLE.replace("initial: loading", "initial: nowhere")
      .replace("call: putNet", "call: putNets")
      .replace("path: $.link", "path: $.speed")
      .replace("address: { kind: input", "addr: { kind: input");
    const messages = check(bad).findings.map((f) => f.message).join("\n");
    expect(messages).toContain('"nowhere" is not in states');
    expect(messages).toContain('operationId "putNets" is not in the contract');
    expect(messages).toContain("$.speed is not in the getNet response");
    expect(messages).toContain('data-ui-id="address" is neither bound');
    expect(messages).toContain('no data-ui-id="addr"');
  });

  test("a missing counterpart is not checked, not failed", () => {
    const r = checkBindings(parseYaml(TABLE.replace("    design: mockups/net.html\n", "")), {
      projectDir: project,
      bindingsFile: join(fd, "frontend-components.md"),
      recordDir: null,
    }).result;
    expect(r.pass).toBe(true);
    expect(r.not_checked.join(" ")).toContain("contract");
    expect(r.not_checked.join(" ")).toContain("design of net");
  });

  test("the sensor passes a Unit without the table and checks one with it", () => {
    expect(runBindingsSensor(join(fd, "functional-spec.md"), project).pass).toBe(true);
    writeFileSync(join(fd, "frontend-components.md"), `# Components\n\n## UI Bindings\n\n\`\`\`yaml\n${TABLE.replace("initial: loading", "initial: gone")}\n\`\`\`\n\n## Other\n`);
    expect(extractBindingsYaml(readFileSync(join(fd, "frontend-components.md"), "utf-8"))).toContain("screens:");
    const r = runBindingsSensor(join(fd, "functional-spec.md"), project);
    expect(r.pass).toBe(false);
    expect(runBindingsSensor(join(fd, "rules.md"), project).pass).toBe(true);
  });

  test("at Code Generation, every ui-id of the table must be in a template", () => {
    writeFileSync(join(fd, "frontend-components.md"), `## UI Bindings\n\n\`\`\`yaml\n${TABLE}\n\`\`\`\n`);
    mkdirSync(join(project, "src", "app"), { recursive: true });
    writeFileSync(join(project, "src", "app", "net-page.html"), '<main data-ui-id="net-page"><input data-ui-id="address"><span data-ui-id="link"></span><i data-ui-id="extra"></i></main>');
    writeFileSync(join(project, "src", "app", "net-page.ts"), '@Component({ template: `<app-panel-button uiId="sav" />` }) export class P {}');
    const cg = join(record, "construction", "u1", "code-generation");
    mkdirSync(cg, { recursive: true });
    writeFileSync(join(cg, "code-summary.md"), "# summary\n");
    const r = runBindingsSensor(join(cg, "code-summary.md"), project);
    expect(r.findings.map((f) => f.message)).toEqual(['no template carries data-ui-id="save"']);
    expect(r.warnings.map((f) => f.message).sort()).toEqual(['data-ui-id="extra" is in no UI Bindings table', 'data-ui-id="sav" is in no UI Bindings table']);
    writeFileSync(join(project, "src", "app", "net-page.ts"), '@Component({ template: `<app-panel-button uiId="save" />` }) export class P {}');
    expect(runBindingsSensor(join(cg, "code-summary.md"), project).pass).toBe(true);
  });
});

describe("angular-device-check traces the device model to the screen and the cases", () => {
  // The worked example of docs/angular/device-gui is the fixture: it must stay consistent.
  const EXAMPLE = join(REPO_ROOT, "docs", "angular", "device-gui", "example");
  const MODEL = join(EXAMPLE, "docs", "device-gui", "device", "device-model.yaml");
  const BINDINGS = join(EXAMPLE, "docs", "device-gui", "bindings", "dashboard.ui-bindings.yaml");
  const FC = join(EXAMPLE, "expected-outputs", "frontend-components.md");
  const CASES_MD = join(EXAMPLE, "docs", "device-gui", "tests", "acceptance-cases.md");

  // biome-ignore lint/suspicious/noExplicitAny: the fixtures are YAML documents the tests mutate freely
  type Yaml = Record<string, any>;
  const load = () => ({
    model: parseYaml(readFileSync(MODEL, "utf-8")) as Yaml,
    table: parseYaml(readFileSync(BINDINGS, "utf-8")) as Yaml,
    cases: parseMarkdownDocument(readFileSync(CASES_MD, "utf-8"), "acceptance-cases.md").cases,
  });
  const run = (model: unknown, table: unknown, cases: unknown[] | null) =>
    checkDevice({ model, projectDir: EXAMPLE, modelFile: MODEL, bindings: table ? [{ file: "fc.md", raw: table }] : [], cases: cases ? { cases: cases as never } : null });
  const messages = (out: ReturnType<typeof run>, level: "findings" | "warnings" = "findings") => out.result[level].map((f) => `${f.where}: ${f.message}`).join("\n");

  test("the worked example passes the bindings, case and device checks with no finding", () => {
    const { model, table, cases } = load();
    const out = run(model, table, cases);
    expect(messages(out) + messages(out, "warnings")).toBe("");
    expect(out.result.checked).toEqual(["model", "contract", "UI Bindings", "acceptance cases"]);
    const bind = checkBindings(table, { projectDir: EXAMPLE, bindingsFile: BINDINGS, recordDir: null }).result;
    expect(bind.findings).toEqual([]);
    expect(bind.warnings).toEqual([]);
    expect(cases.length).toBe(16);
    const matrix = renderDeviceMatrix(out);
    expect(matrix).toContain("| SAF-003 | emergency |");
    expect(matrix).toContain("`estop-button`");
  });

  test("reports a broken model: unknown states, rules, kinds and an emergency command behind a confirmation", () => {
    const { model } = load();
    model.commands.startRun.allowedIn = ["idle", "warming"];
    model.commands.pauseRun.safety = ["SAF-999"];
    model.safety["SAF-001"].kind = "door";
    model.commands.emergencyStop.confirm = "required";
    model.transitions.push({ from: "idle", to: "nowhere", by: "jump" });
    const text = messages(run(model, null, null));
    expect(text).toContain('commands.startRun.allowedIn: "warming" is not a device state');
    expect(text).toContain("commands.pauseRun.safety: SAF-999 is not a rule under safety");
    expect(text).toContain("safety.SAF-001.kind: kind must be one of");
    expect(text).toContain("commands.emergencyStop.confirm: an emergency command is never behind a confirmation");
    expect(text).toContain('"nowhere" is not a device state');
    expect(text).toContain('"jump" is not a command');
  });

  test("reports commands and the state source missing from the contract, and writes not in the model", () => {
    const { model } = load();
    model.commands.openDoor = { allowedIn: ["idle"] };
    model.state.source.path = "$.mode";
    delete model.commands.ackAlarms;
    const out = run(model, null, null);
    expect(messages(out)).toContain('commands.openDoor: operationId "openDoor" is not in the contract');
    expect(messages(out)).toContain("state.source.path: $.mode is not in the getDeviceStatus response");
    expect(messages(out, "warnings")).toContain("(ackAlarms) changes the device but is not a command of the model");
    expect(out.result.not_checked).toEqual(["UI Bindings (no table given)", "acceptance cases (no angular-acceptance-cases.json given)"]);
  });

  test("an ungated restricted command, a missing confirmation and a gated emergency stop are found on the screen", () => {
    const { model, table } = load();
    const els = table.screens.dashboard.elements;
    delete els["start-button"].enabledWhen;
    delete els["stop-button"].on.press.confirm;
    els["estop-button"].enabledWhen = "device.state == 'running'";
    delete els["start-confirm-cancel"];
    els["pause-button"].enabledWhen = "state == 'ready'";
    const out = run(model, table, null);
    const text = messages(out);
    expect(text).toContain("start-button.enabledWhen: startRun is allowed only in idle; gate the element");
    expect(text).toContain("stop-button.on.press: stopRun needs a confirmation");
    expect(text).toContain("estop-button.enabledWhen: emergencyStop is the emergency command; its element is never disabled");
    expect(text).toContain("pause-button.enabledWhen: pauseRun is allowed only in running; enabledWhen must test device.state positively");
    expect(text).toContain("no element of screen dashboard has on.press.cancels: start-button");
  });

  test("a gate that lets a command through in a forbidden state is an error, however it is written", () => {
    const gated = (gate: string) => {
      const { model, table } = load();
      table.screens.dashboard.elements["start-button"].enabledWhen = gate;
      return messages(run(model, table, null));
    };
    const tail = " && device.doorClosed && !device.stale && state == 'ready'";
    expect(gated(`true${tail}`)).toContain("enabledWhen must test device.state positively");
    expect(gated(`device.state != 'idle'${tail}`)).toContain("enabledWhen must test device.state positively");
    expect(gated(`device.isIdle${tail}`)).toContain("enabledWhen must test device.state positively");
    expect(gated(`device.state == 'idle'${tail} || true`)).toContain("enabledWhen must test device.state positively");
    expect(gated(`['idle','running'].includes(device.state)${tail}`)).toContain("lets startRun be sent in 'running'");
    expect(gated(`device.state == 'idle' && device.doorClosed && state == 'ready'`)).toContain("must not be sent while the device state is stale");
    expect(gated(`device.state == 'idle' && device.doorClosed && !device.stale`)).toContain("must not be sent while another command is in flight");
    expect(gated(`(device.state == 'idle' || device.state === "idle")${tail}`)).toBe("");
  });

  test("the emergency stop cannot be hidden, delayed, moved off a press or dropped from the screen", () => {
    const { model, table } = load();
    const estop = table.screens.dashboard.elements["estop-button"];
    estop.enabledWhen = "device.connected";
    estop.visibleWhen = "state == 'ready'";
    estop.on.longPress = { ...estop.on.press, transition: "sending" };
    delete estop.on.press;
    const text = messages(run(model, table, null));
    expect(text).toContain("its element is never disabled");
    expect(text).toContain("its element is always shown");
    expect(text).toContain("estop-button.on.longPress: emergencyStop is a device command; it is sent only when the person presses");
    expect(text).toContain("it does not wait in a screen state");
    const { model: m2, table: t2 } = load();
    m2.commands.emergencyStop.ui = "none";
    delete t2.screens.dashboard.elements["estop-button"].on;
    const text2 = messages(run(m2, t2, null));
    expect(text2).toContain("commands.emergencyStop.ui: an emergency command always has a screen element");
    expect(text2).toContain("commands.emergencyStop: no screen element sends the emergency command");
  });

  test("a command sent on entering a screen, and a model left with placeholders, are errors", () => {
    const { model, table } = load();
    table.screens.dashboard.onEnter = { call: "startRun" };
    expect(messages(run(model, table, null))).toContain("screens.dashboard.onEnter.call: startRun is a device command");
    const { model: m2 } = load();
    m2.device = "<device-id>";
    m2.safety["SAF-001"].statement = "UNKNOWN";
    const text = messages(run(m2, null, null));
    expect(text).toContain('not filled in yet (template placeholder or UNKNOWN): device: "<device-id>"');
    expect(text).toContain("safety.SAF-001.statement");
  });

  test("a safety rule no case verifies is an error; a command no case asserts is a warning", () => {
    const { model, table, cases } = load();
    const kept = cases.filter((c) => !(c.requirements ?? []).includes("SAF-003") && !c.expectedApi.some((r) => r.path.endsWith("/alarms/ack")));
    const out = run(model, table, kept);
    expect(messages(out)).toContain("safety.SAF-003: no acceptance case verifies SAF-003");
    expect(messages(out, "warnings")).toContain("commands.ackAlarms: no acceptance case expects the request POST /api/v1/alarms/ack");
  });

  test("one operationId in two apiSpecs is an error, not a silent replacement", () => {
    const { model } = load();
    const dir = mkdtempSync(join(tmpdir(), "angular-device-dup-"));
    const second = join(dir, "alarm-api.openapi.yaml");
    writeFileSync(second, "openapi: 3.0.3\ninfo: { title: x, version: '1' }\nservers: [{ url: /api/v1 }]\npaths:\n  /other/start:\n    post:\n      operationId: startRun\n      responses: { '202': { description: ok } }\n");
    model.apiSpecs.push(second);
    try {
      expect(messages(run(model, null, null))).toContain(`duplicate operationId "startRun" (also in docs/device-gui/api/device-api.openapi.yaml)`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a confirmation is answered only by a press, and its cancel answer never moves the device", () => {
    const { model, table } = load();
    const els = table.screens.dashboard.elements;
    els["start-confirm-cancel"].on = { change: { cancels: "start-button" } };
    els["stop-confirm-cancel"].on.press.call = "stopRun";
    const text = messages(run(model, table, null));
    expect(text).toContain("start-confirm-cancel.on.change: cancels: start-button answers a confirmation, which is answered by pressing (on.press), not on change");
    expect(text).toContain("no element of screen dashboard has on.press.cancels: start-button");
    expect(text).toContain("stop-confirm-cancel.on.press.call: the cancel answer of stop-button sends stopRun itself: cancelling would do what the person declined");
    const { model: m2, table: t2 } = load();
    t2.screens.dashboard.elements["stop-confirm-cancel"].on.press.call = "pauseRun";
    expect(messages(run(m2, t2, null))).toContain(
      "stop-confirm-cancel.on.press.call: the cancel answer of stop-button sends the device command pauseRun: a cancel must not move the device (call a notice operation, or nothing)",
    );
  });

  test("whether a cancel tells the backend is decided per dialog in the bindings: a notice operation, never a device command", () => {
    const dir = mkdtempSync(join(tmpdir(), "angular-device-cancel-"));
    const notices = join(dir, "confirm-api.openapi.yaml");
    writeFileSync(
      notices,
      "openapi: 3.0.3\ninfo: { title: x, version: '1' }\nservers: [{ url: /api/v1 }]\npaths:\n  /device/confirmations/cancel:\n    post:\n      operationId: cancelConfirmation\n      responses: { '204': { description: ok } }\n",
    );
    try {
      const { model, table, cases } = load();
      model.apiSpecs.push(notices);
      // Only the stop dialog tells the backend; the start dialog's cancel still sends nothing.
      table.screens.dashboard.elements["stop-confirm-cancel"].on.press.call = "cancelConfirmation";
      const out = run(model, table, cases);
      expect(messages(out)).toBe("");
      const warnings = messages(out, "warnings");
      expect(warnings).not.toContain("cancelConfirmation) changes the device but is not a command");
      expect(warnings).not.toContain("calls cancelConfirmation, which changes the device");
      expect(warnings).toContain("stop-confirm-cancel.on.press.call: no acceptance case expects the cancel notice POST /api/v1/device/confirmations/cancel (and that stopRun is not sent)");
      const matrix = renderDeviceMatrix(out);
      expect(matrix).toContain("`stopRun` | running, paused | required (cancel: `cancelConfirmation`)");
      expect(matrix).not.toContain("`startRun` | idle | required (cancel:");

      const ps = generatePerspectives({ tables: [{ file: "dashboard.ui-bindings.yaml", raw: table }], model: out.model, operations: out.operations });
      expect(ps.find((p) => p.id === "BT-stop-button-confirm-cancel")?.statement).toContain("（キャンセルの通知 POST /device/confirmations/cancel だけを送る）");
      expect(ps.find((p) => p.id === "BT-start-button-confirm-cancel")?.statement).not.toContain("キャンセルの通知");

    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a case request is matched against the server base path, and its body and mocked statuses against the contract", () => {
    const { model, table, cases } = load();
    const start = cases.find((c) => c.expectedApi.some((r) => r.path === "/api/v1/device/run/start"));
    if (!start) throw new Error("the example has a case that starts the run");
    const edited = cases.map((c) =>
      c === start
        ? {
            ...c,
            expectedApi: c.expectedApi.map((r) => (r.path === "/api/v1/device/run/start" ? { ...r, path: "/wrong-prefix/v99/device/run/start" } : r)),
            mockApi: [...c.mockApi, { method: "POST", path: "/api/v1/device/run/start", status: 418, raw: "" }],
          }
        : c,
    );
    const out = run(model, table, edited);
    const warnings = messages(out, "warnings");
    expect(warnings).toContain(`cases.${start.id}.expectedApi: POST /wrong-prefix/v99/device/run/start is no operation of the contract`);
    expect(warnings).toContain(`cases.${start.id}.mockApi: startRun declares no 418 response`);
    const setpoint = cases.map((c) => (c === start ? { ...c, expectedApi: [{ method: "PUT", path: "/api/v1/device/setpoint", body: { setpont: 60 }, raw: "" }] } : c));
    expect(messages(run(model, table, setpoint))).toContain(`cases.${start.id}.expectedApi: "setpont" is not a property of the putSetpoint request body`);
    // A path without the base, or under another base, does not count as asserting the command.
    const noBase = cases.map((c) => ({ ...c, expectedApi: c.expectedApi.map((r) => ({ ...r, path: r.path.replace("/api/v1", "") })) }));
    expect(messages(run(model, table, noBase), "warnings")).toContain("commands.startRun: no acceptance case expects the request POST /api/v1/device/run/start");
  });

  test("request paths: the server base is part of the path; without servers any prefix is accepted", () => {
    const doc = (servers: string) => parseYaml(`openapi: 3.0.3\n${servers}paths:\n  /runs/{id}:\n    put:\n      operationId: putRun\n      requestBody: { $ref: "#/components/requestBodies/Run" }\n      responses: { "200": { $ref: "#/components/responses/Ok" } }\ncomponents:\n  requestBodies:\n    Run: { content: { application/json: { schema: { type: object, properties: { a: { type: integer } } } } } }\n  responses:\n    Ok: { description: ok, content: { application/json: { schema: { type: object, properties: { b: { type: string } } } } } }\n`);
    const [withBase] = operationsOf(doc("servers: [{ url: 'https://device.local:8080/api/v1/' }]\n"), "x");
    expect(withBase.basePath).toBe("/api/v1");
    expect(withBase.requestSchema).toBeDefined();
    expect(withBase.responseSchema).toBeDefined();
    expect(requestMatches(withBase, "/api/v1/runs/7?x=1")).toBe(true);
    expect(requestMatches(withBase, "http://localhost:4200/api/v1/runs/7")).toBe(true);
    expect(requestMatches(withBase, "/runs/7")).toBe(false);
    expect(requestMatches(withBase, "/wrong/v99/runs/7")).toBe(false);
    const [variable] = operationsOf(doc("servers: [{ url: '/api/{version}' }]\n"), "x");
    expect(requestMatches(variable, "/api/v2/runs/7")).toBe(true);
    const [noServers] = operationsOf(doc(""), "x");
    expect(noServers.basePath).toBeUndefined();
    expect(requestMatches(noServers, "/anything/runs/7")).toBe(true);
    expect(requestMatches(noServers, "/anything/runs/7/more")).toBe(false);
  });

  test("the command reads an intent record, writes the matrix and exits 1 on an error", () => {
    const project = mkdtempSync(join(tmpdir(), "aidlc-angular-device-"));
    try {
      cpSync(join(EXAMPLE, "docs"), join(project, "docs"), { recursive: true });
      const record = join(project, "aidlc", "spaces", "default", "intents", "i1");
      mkdirSync(join(record, "construction", "dashboard", "functional-design"), { recursive: true });
      // The record's frontend-components.md only points at the table file (bindingsFile:), as in the example.
      cpSync(FC, join(record, "construction", "dashboard", "functional-design", "frontend-components.md"));
      const opts = { timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS), encoding: "utf-8" as const, env: { ...process.env, AIDLC_PROJECT_DIR: project } };
      const conv = spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "angular-cases.ts"), "docs/device-gui/tests/acceptance-cases.md", "--out", join(record, "construction", "build-and-test")], opts);
      expect(conv.status, conv.stdout).toBe(0);
      const tool = join(PLUGIN_ROOT, "tools", "angular-device-check.ts");
      const model = "docs/device-gui/device/device-model.yaml";
      const ok = spawnSync(process.execPath, [tool, model, "--record", record, "--matrix", "safety-matrix.md"], opts);
      expect(ok.status, ok.stdout + ok.stderr).toBe(0);
      expect(ok.stdout).toContain("Checked: model, contract, UI Bindings, acceptance cases");
      expect(readFileSync(join(project, "safety-matrix.md"), "utf-8")).toContain("# Device safety matrix: sample-process-unit");
      writeFileSync(join(project, model), readFileSync(join(project, model), "utf-8").replace("allowedIn: [idle]\n", "allowedIn: [warming]\n"));
      const bad = spawnSync(process.execPath, [tool, model, "--json"], opts);
      expect(bad.status).toBe(1);
      expect(JSON.parse(bad.stdout).findings[0].message).toContain('"warming" is not a device state');
      expect(spawnSync(process.execPath, [tool], opts).status).toBe(2);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});

describe("the binding table file, data-ui-id attachment, coverage and test perspectives", () => {
  // The worked example of docs/angular/device-gui is the fixture here too.
  const EXAMPLE = join(REPO_ROOT, "docs", "angular", "device-gui", "example");
  const MODEL = join(EXAMPLE, "docs", "device-gui", "device", "device-model.yaml");
  const BINDINGS = join(EXAMPLE, "docs", "device-gui", "bindings", "dashboard.ui-bindings.yaml");
  const FC = join(EXAMPLE, "expected-outputs", "frontend-components.md");
  const DRAFT = join(EXAMPLE, "expected-outputs", "ui-bindings-draft.yaml");
  const DESIGN = join(EXAMPLE, "docs", "device-gui", "design", "dashboard.html");
  const ID_MAP = join(EXAMPLE, "docs", "device-gui", "design", "dashboard.ui-ids.yaml");
  const HANDOFF = join(EXAMPLE, "design-handoff", "dashboard.html");
  const CASES_MD = join(EXAMPLE, "docs", "device-gui", "tests", "acceptance-cases.md");
  // biome-ignore lint/suspicious/noExplicitAny: the fixtures are YAML documents the tests mutate freely
  type Yaml = Record<string, any>;
  const table = () => parseYaml(readFileSync(BINDINGS, "utf-8")) as Yaml;
  const ctx = { projectDir: EXAMPLE, bindingsFile: BINDINGS, recordDir: null };
  const texts = (fs: { where: string; message: string }[]) => fs.map((f) => `${f.where}: ${f.message}`).join("\n");
  const opts = () => ({ timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS), encoding: "utf-8" as const, env: { ...process.env, AIDLC_PROJECT_DIR: EXAMPLE } });
  const tool = (name: string) => join(PLUGIN_ROOT, "tools", name);
  const byIdOf = (ps: { id: string; cases: string[] }[], id: string) => ps.find((p) => p.id === id) ?? { cases: ["missing"] };

  test("frontend-components.md points at the table file, and every reader follows the pointer", () => {
    const t = loadBindings(FC, EXAMPLE);
    if (t === null || typeof t === "string") throw new Error(String(t));
    expect(t.file).toBe(BINDINGS);
    expect(t.raw).toEqual(table());
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-pointer-"));
    try {
      writeFileSync(join(dir, "extra.md"), "## UI Bindings\n\n```yaml\nbindingsFile: x.yaml\nscreens: {}\n```\n");
      expect(String(loadBindings(join(dir, "extra.md"), dir))).toContain("bindingsFile");
      writeFileSync(join(dir, "gone.md"), "## UI Bindings\n\n```yaml\nbindingsFile: nowhere.yaml\n```\n");
      expect(typeof loadBindings(join(dir, "gone.md"), dir)).toBe("string");
      // A pointer at itself, or from a table file, is refused rather than followed forever.
      writeFileSync(join(dir, "self.md"), "## UI Bindings\n\n```yaml\nbindingsFile: self.md\n```\n");
      expect(String(loadBindings(join(dir, "self.md"), dir))).toContain("is a Markdown file");
      writeFileSync(join(dir, "self.ui-bindings.yaml"), "bindingsFile: self.ui-bindings.yaml\n");
      expect(String(loadBindings(join(dir, "self.ui-bindings.yaml"), dir))).toContain("this file is the table itself");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("angular-ui-ids finds pressable elements without an id, but not the copies of a repeated row", () => {
    const r = reportIds('<body><ul><li data-ui-id="row"><button>x</button></li><li><button>x</button></li></ul><a href="#">go</a></body>');
    expect(r.missing.map((e) => e.tag)).toEqual(["button", "a"]);
    expect(reportIds('<body><a href="#" data-ui-ignore="elsewhere">go</a><i data-ui-id="Bad"></i><i data-ui-id="x"></i><b data-ui-id="x"></b></body>')).toMatchObject({
      missing: [],
      invalid: ["Bad"],
      duplicates: ["x"],
    });
    const design = reportIds(readFileSync(DESIGN, "utf-8"));
    expect(design.missing).toEqual([]);
    expect(design.ids.length).toBe(24);
  });

  test("the designer's replaced HTML gets its ids back from the record; a renamed button and the new link go to a person", () => {
    const map = readMap(parseYaml(readFileSync(ID_MAP, "utf-8")));
    if (typeof map === "string") throw new Error(map);
    const html = readFileSync(HANDOFF, "utf-8");
    expect(reportIds(html).ids).toEqual([]);
    const r = applyMap(html, map);
    expect(r.attached.length).toBe(23);
    expect([...r.ambiguous, ...r.notFound, ...r.conflicts]).toEqual([]);
    // 「すべて確認」 became 「警報をすべて確認」: the same button or a new one is for a person to say.
    expect(r.unsure.map((u) => [u.id, u.was, u.now])).toEqual([["alarm-ack-button", "すべて確認", "警報をすべて確認"]]);
    expect(r.missing.map((e) => e.attrs.get("class"))).toEqual(["help-link", "btn btn--secondary"]);
    // Only attributes were added: removing them gives the designer's file back byte for byte.
    expect(r.html.replace(/ data-ui-id="[^"]*"/g, "")).toBe(html);
    const back = [...reportIds(r.html).ids.map((x) => x.id), "alarm-ack-button"].sort();
    expect(back).toEqual(reportIds(readFileSync(DESIGN, "utf-8")).ids.map((x) => x.id).sort());
  });

  test("a copied panel makes a re-attachment ambiguous instead of guessed, and a removed element is reported", () => {
    const map = recordMap('<body><section class="panel"><button class="btn" data-ui-id="ok-button">OK</button></section></body>', "x.html");
    const twice = applyMap('<body><section class="panel"><button class="btn">OK</button></section><section class="panel"><button class="btn">OK</button></section></body>', map);
    expect(twice.attached).toEqual([]);
    expect(twice.ambiguous.map((a) => a.id)).toEqual(["ok-button"]);
    expect(applyMap("<body><p>gone</p></body>", map).notFound).toEqual(["ok-button"]);
    // A new button whose text holds the old one's is not taken for it.
    const renamed = applyMap('<body><section class="panel"><button class="btn">OK and close</button></section></body>', map);
    expect(renamed.attached).toEqual([]);
    expect(renamed.unsure.map((u) => u.id)).toEqual(["ok-button"]);
  });

  test("buttons that look alike are each named; only rows of a list are sample copies; a textarea's text is not markup", () => {
    const bar = reportIds('<body><div class="bar"><button class="btn" data-ui-id="start">Start</button><button class="btn">Emergency stop</button></div></body>');
    expect(bar.missing.map((e) => e.text)).toEqual(["Emergency stop"]);
    const rows = reportIds('<body><div role="list"><div class="row" data-ui-id="row"><button>x</button></div><div class="row"><button>x</button></div></div></body>');
    expect(rows.missing.map((e) => e.n)).toEqual([4]);
    const area = reportIds("<body><textarea data-ui-id=\"note\"><button>fake</button></textarea><svg><![CDATA[<button>z</button>]]></svg></body>");
    expect(area.missing).toEqual([]);
  });

  test("the angular-ui-ids command assigns, ignores, records and stays a dry run without --write", () => {
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-ui-ids-"));
    try {
      const html = join(dir, "s.html");
      const original = '<body>\n  <button class="go">Go</button>\n  <a href="help.html">Help</a>\n</body>\n';
      writeFileSync(html, original);
      const o = opts();
      const first = spawnSync(process.execPath, [tool("angular-ui-ids.ts"), html], o);
      expect(first.status).toBe(1);
      expect(first.stdout).toContain("#2 <button class=\"go\"> \"Go\" can be pressed or typed into but has no data-ui-id");
      const dry = spawnSync(process.execPath, [tool("angular-ui-ids.ts"), html, "--assign", "2=go-button", "--ignore", "3=outside"], o);
      expect(dry.status, dry.stdout).toBe(0);
      expect(readFileSync(html, "utf-8")).toBe(original);
      const map = join(dir, "s.ui-ids.yaml");
      const write = spawnSync(process.execPath, [tool("angular-ui-ids.ts"), html, "--assign", "2=go-button", "--ignore", "3=outside", "--write", "--record", map], o);
      expect(write.status, write.stdout + write.stderr).toBe(0);
      expect(readFileSync(html, "utf-8")).toBe('<body>\n  <button class="go" data-ui-id="go-button">Go</button>\n  <a href="help.html" data-ui-ignore="outside">Help</a>\n</body>\n');
      writeFileSync(html, original.replace("Go", "Start"));
      const unsure = spawnSync(process.execPath, [tool("angular-ui-ids.ts"), html, "--apply", map, "--write", "--record", map], o);
      expect(unsure.status).toBe(1);
      expect(unsure.stdout).toContain('go-button: the best match #2 <button class="go"> "Start" has other text ("Go" before)');
      expect(unsure.stdout).toContain("recording now would drop them from the map");
      expect(readFileSync(map, "utf-8")).toContain("go-button");
      const again = spawnSync(process.execPath, [tool("angular-ui-ids.ts"), html, "--apply", map, "--assign", "2=go-button", "--write", "--record", map], o);
      expect(again.status, again.stdout).toBe(0);
      expect(readFileSync(html, "utf-8")).toContain('data-ui-id="go-button">Start<');
      expect(spawnSync(process.execPath, [tool("angular-ui-ids.ts"), html, "--assign", "2"], o).status).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a draft with x-review marks fails until people answer, and --review lists the safety question first", () => {
    const draft = checkBindings(parseYaml(readFileSync(DRAFT, "utf-8")), { ...ctx, bindingsFile: DRAFT }).result;
    expect(draft.findings.length).toBe(5);
    expect(draft.findings.every((f) => f.message.startsWith("still marked for review (x-review)"))).toBe(true);
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-review-"));
    try {
      const out = join(dir, "bindings-review.md");
      const r = spawnSync(process.execPath, [tool("angular-bindings-check.ts"), "expected-outputs/ui-bindings-draft.yaml", "--review", out], opts());
      expect(r.status).toBe(1);
      expect(r.stdout).toContain("5 error(s), 0 warning(s), 5 of them x-review");
      const review = readFileSync(out, "utf-8");
      expect(review.indexOf("非常停止")).toBeGreaterThan(-1);
      expect(review.indexOf("非常停止")).toBeLessThan(review.indexOf("装置状態 preparing"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const t = table();
    t.screens.dashboard.elements["stop-button"]["x-review"] = "decide";
    t.screens.dashboard["x-note"] = "not an id";
    const text = texts(checkBindings(t, ctx).result.findings);
    expect(text).toContain("stop-button: still marked for review (x-review): decide");
  });

  test("a button with no event, a pressable element with no id and an operation no screen calls are errors", () => {
    const t = table();
    delete t.screens.dashboard.elements["start-button"].on;
    expect(texts(checkBindings(t, ctx).result.findings)).toContain('start-button: a button with no "on" event');
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-coverage-"));
    try {
      cpSync(join(EXAMPLE, "docs"), join(dir, "docs"), { recursive: true });
      const html = join(dir, "docs", "device-gui", "design", "dashboard.html");
      writeFileSync(html, readFileSync(html, "utf-8").replace(' data-ui-id="start-button"', ""));
      const file = join(dir, "docs", "device-gui", "bindings", "dashboard.ui-bindings.yaml");
      const t2 = parseYaml(readFileSync(file, "utf-8")) as Yaml;
      expect(texts(checkBindings(t2, { projectDir: dir, bindingsFile: file, recordDir: null }).result.findings)).toContain(
        "can be pressed or typed into but has no data-ui-id",
      );
      cpSync(DESIGN, html);
      const o = { ...opts(), env: { ...process.env, AIDLC_PROJECT_DIR: dir } };
      const rel = "docs/device-gui/bindings/dashboard.ui-bindings.yaml";
      expect(spawnSync(process.execPath, [tool("angular-bindings-check.ts"), rel, "--coverage"], o).status).toBe(0);
      writeFileSync(file, readFileSync(file, "utf-8").replace("source: { call: listAlarms, poll: 2s, path: $.items }", "source: { call: getDeviceStatus, poll: 1s, path: $.state }"));
      const missing = spawnSync(process.execPath, [tool("angular-bindings-check.ts"), rel, "--coverage"], o);
      expect(missing.status).toBe(1);
      expect(missing.stdout).toContain('operationId "listAlarms" (GET /alarms) is called by no screen element');
      writeFileSync(file, `${readFileSync(file, "utf-8")}unbound:\n  listAlarms: "the alarm list moves to another screen"\n`);
      expect(spawnSync(process.execPath, [tool("angular-bindings-check.ts"), rel, "--coverage"], o).status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("the device check fails on a command no screen sends and on a table still marked for review", () => {
    const model = parseYaml(readFileSync(MODEL, "utf-8"));
    const run = (raw: unknown) => texts(checkDevice({ model, projectDir: EXAMPLE, modelFile: MODEL, bindings: [{ file: "t.yaml", raw }], cases: null }).result.findings);
    const t = table();
    delete t.screens.dashboard.elements["alarm-ack-button"].on;
    t.screens.dashboard.elements["alarm-ack-button"].kind = "text";
    expect(run(t)).toContain("commands.ackAlarms: no screen element calls it");
    expect(run(parseYaml(readFileSync(DRAFT, "utf-8")))).toContain("the UI Bindings are still a draft here (x-review)");
  });

  test("angular-binding-tests derives the perspectives of the example and matches them to the cases and specs", () => {
    const out = checkDevice({ model: parseYaml(readFileSync(MODEL, "utf-8")), projectDir: EXAMPLE, modelFile: MODEL, bindings: [], cases: null });
    const ps = generatePerspectives({ tables: [{ file: BINDINGS, raw: table() }], model: out.model, operations: out.operations });
    expect(ps.length).toBe(75);
    expect(ps.filter((p) => p.safety.length).length).toBe(52);
    const ids = ps.map((p) => p.id);
    expect(ids).toContain("BT-start-button-not-in-running");
    expect(ids).toContain("BT-estop-button-always");
    // The emergency stop is still sent with stale data; every other command is not.
    expect(ps.find((p) => p.id === "BT-estop-button-stale")?.expect).toBe("sends");
    expect(ps.find((p) => p.id === "BT-start-button-stale")?.expect).toBe("not-sent");
    const cases = parseMarkdownDocument(readFileSync(CASES_MD, "utf-8"), "acceptance-cases.md").cases;
    matchCases(ps, cases as never, out.model, out.operations, [{ file: BINDINGS, raw: table() }]);
    expect(ps.filter((p) => p.cases.length).length).toBe(24);
    expect(byIdOf(ps, "BT-estop-button-always").cases).toEqual([]);
    const byId = new Map(ps.map((p) => [p.id, p]));
    // Two error kinds share HTTP 409: the error body's code tells which one a case shows.
    expect(byId.get("BT-start-button-error-interlock")?.cases).toEqual(["ST-DASH-013"]);
    expect(byId.get("BT-start-button-error-state-conflict")?.cases).toEqual([]);
    expect(coverageFindings(ps, { cases: true, specs: false }, [])).toEqual([]);
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-bt-"));
    try {
      writeFileSync(
        join(dir, "a.spec.ts"),
        "it('[BT-start-button-sending] locks the buttons', () => {});\nit('[BT-gone-button-sends] old', () => {});\nxit('[BT-stop-button-sending] later', () => {});\n// TODO BT-pause-button-sending\n",
      );
      const unknown = matchSpecs(ps, [join(dir, "a.spec.ts")], dir);
      expect(unknown.map((u) => u.id)).toEqual(["BT-gone-button-sends"]);
      expect(byId.get("BT-start-button-sending")?.specs.length).toBe(1);
      expect(byId.get("BT-stop-button-sending")?.specs).toEqual([]);
      expect(byId.get("BT-pause-button-sending")?.specs).toEqual([]);
      const f = coverageFindings(ps, { cases: true, specs: true }, unknown);
      const errors = f.filter((x) => x.level === "error").map((x) => x.where);
      expect(errors).toContain("BT-start-button-not-in-running");
      expect(errors).not.toContain("BT-start-button-sending");
      expect(f.filter((x) => x.level === "warning").map((x) => x.message).join("\n")).toContain("BT-gone-button-sends is not a perspective");
      const cli = spawnSync(
        process.execPath,
        [tool("angular-binding-tests.ts"), "docs/device-gui/bindings/dashboard.ui-bindings.yaml", "--model", "docs/device-gui/device/device-model.yaml", "--out", dir],
        opts(),
      );
      expect(cli.status, cli.stdout + cli.stderr).toBe(0);
      expect(cli.stdout).toContain("75 perspective(s) (52 behind a safety rule)");
      expect(readFileSync(join(dir, "binding-tests.md"), "utf-8")).toContain("BT-estop-button-always");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("angular-openapi-check keeps an OpenAPI draft from passing as a confirmed contract", () => {
  const EXAMPLE = join(REPO_ROOT, "docs", "angular", "device-gui", "example");
  const FINAL = join(EXAMPLE, "docs", "device-gui", "api", "device-api.openapi.yaml");
  const DRAFT = join(EXAMPLE, "expected-outputs", "openapi-draft.yaml");
  // biome-ignore lint/suspicious/noExplicitAny: the fixtures are YAML documents the tests mutate freely
  type Yaml = Record<string, any>;
  const load = (f: string) => parseYaml(readFileSync(f, "utf-8")) as Yaml;
  const text = (out: ReturnType<typeof checkOpenApi>, level: "findings" | "warnings" = "findings") => out.result[level].map((f) => `${f.where}: ${f.message}`).join("\n");
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (typeof v !== "object" || v === null) return v;
    return Object.fromEntries(Object.entries(v).filter(([k]) => k !== "x-review").map(([k, x]) => [k, strip(x)]));
  };

  test("the confirmed example passes, with the one accepted warning on the emergency stop", () => {
    const out = checkOpenApi([{ file: "api.yaml", doc: load(FINAL) }]);
    expect(text(out)).toBe("");
    expect(out.operations).toBe(9);
    expect(out.result.warnings.map((w) => w.where)).toEqual(['api.yaml: paths["/device/emergency-stop"].post.responses']);
  });

  test("every x-review of the draft is an error, listed safety first with its source", () => {
    const out = checkOpenApi([{ file: "draft.yaml", doc: load(DRAFT) }]);
    expect(out.marks.length).toBe(10);
    expect(out.result.findings.length).toBe(10);
    expect(out.marks.filter((m) => m.safety).length).toBe(4);
    expect(text(out)).toContain('draft.yaml: paths["/device/emergency-stop"].post: still marked for review (x-review) [safety]: 非常停止が断られる');
    const table = renderReview(out.marks);
    expect(table).toContain("10 item(s).");
    const rows = table.split("\n").filter((l) => /^\| \d+ \|/.test(l));
    expect(rows.slice(0, 4).every((r) => r.includes("| yes |"))).toBe(true);
    expect(table).toContain("sources/command-list.md #7");
    expect(text(checkOpenApi([{ file: "draft.yaml", doc: strip(load(DRAFT)) }]))).toBe("");
  });

  test("a document a device GUI cannot be built on is reported", () => {
    const doc = load(FINAL);
    delete doc.paths["/device/run/pause"].post.operationId;
    doc.paths["/device/run/resume"].post.operationId = "startRun";
    doc.components.schemas.SetpointRequest.properties.setpoint = { type: "integer" };
    doc.components.schemas.ApiError.properties = { message: { type: "string" } };
    doc.paths["/device/run/stop"].post.responses = {};
    delete doc.servers;
    doc.info["x-review"] = "API の版は何か";
    const out = checkOpenApi([{ file: "a.yaml", doc }]);
    expect(text(out)).toContain('paths["/device/run/pause"].post: no operationId');
    expect(text(out)).toContain('"startRun" is already the operationId of POST /device/run/start');
    expect(text(out)).toContain('paths["/device/run/stop"].post.responses: no responses');
    expect(text(out)).toContain("a.yaml: info: still marked for review (x-review): API の版は何か");
    const warnings = text(out, "warnings");
    expect(warnings).toContain("the number setpoint has no minimum and maximum");
    expect(warnings).toContain("no `code` in the error body");
    expect(warnings).toContain("a.yaml: servers: no servers");
    expect(checkOpenApi([{ file: "b.yaml", doc: "not a map" }]).result.findings[0].message).toContain("YAML or JSON map");
    expect(reviewMarks({ paths: { "/x": { get: { "x-review": { question: "q", safety: true }, "x-draft-source": "memo" } } } }, "c.yaml")[0]).toMatchObject({ where: 'paths["/x"].get', safety: true, source: "memo" });
  });

  test("an empty mark stays open, and valid OpenAPI forms raise no false warnings or crash", () => {
    const doc = parseYaml(`openapi: 3.1.0
servers: [{ url: /api }]
paths:
  /a:
    post:
      operationId: doA
      x-review: # an unquoted note becomes a comment and leaves the mark empty
      requestBody: { content: { application/json: { schema: { type: object, properties: { n: { type: [integer, "null"], exclusiveMinimum: 0, exclusiveMaximum: 10 } } } } } }
      responses: { 2XX: { description: ok }, 4XX: { $ref: "#/components/responses/E" } }
    head:
      responses: { "200": { description: ok } }
components:
  responses: { E: { description: e, content: { application/json: { schema: { $ref: "#/components/schemas/A" } } } } }
  schemas:
    A: { allOf: [{ $ref: "#/components/schemas/B" }] }
    B: { allOf: [{ $ref: "#/components/schemas/A" }, { type: object, properties: { code: { type: string } } }] }
`);
    const out = checkOpenApi([{ file: "e.yaml", doc }]);
    expect(out.marks.length).toBe(1);
    expect(text(out)).toContain('paths["/a"].post: still marked for review (x-review): (an empty x-review');
    expect(text(out)).toContain('paths["/a"].head: no operationId');
    expect(text(out, "warnings")).toBe("");
    expect(out.operations).toBe(2);
  });

  test("the device check refuses a model whose contract is still a draft", () => {
    const model = parseYaml(readFileSync(join(EXAMPLE, "docs", "device-gui", "device", "device-model.yaml"), "utf-8")) as Yaml;
    model.apiSpecs = ["expected-outputs/openapi-draft.yaml"];
    const out = checkDevice({ model, projectDir: EXAMPLE, modelFile: "m.yaml", bindings: [], cases: null });
    const errs = out.result.findings.map((f) => `${f.where}: ${f.message}`).join("\n");
    expect(errs).toContain("the contract is still a draft here (x-review): 装置状態の一覧");
    expect(out.result.findings.filter((f) => f.message.includes("still a draft")).length).toBe(10);
  });

  test("the command writes the review table and exits 1 on a draft, 0 on the confirmed contract, 2 on bad usage", () => {
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-openapi-"));
    try {
      const opts = { timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS), encoding: "utf-8" as const, env: { ...process.env, AIDLC_PROJECT_DIR: EXAMPLE } };
      const tool = join(PLUGIN_ROOT, "tools", "angular-openapi-check.ts");
      const review = join(dir, "sub", "openapi-review.md");
      const draft = spawnSync(process.execPath, [tool, "expected-outputs/openapi-draft.yaml", "--review", review], opts);
      expect(draft.status, draft.stdout + draft.stderr).toBe(1);
      expect(draft.stdout).toContain("10 open review item(s)");
      expect(readFileSync(review, "utf-8")).toContain("# OpenAPI: open review items");
      const ok = spawnSync(process.execPath, [tool, "docs/device-gui/api/device-api.openapi.yaml", "--json"], opts);
      expect(ok.status, ok.stdout).toBe(0);
      expect(JSON.parse(ok.stdout)).toMatchObject({ pass: true, operations: 9, review: [] });
      expect(spawnSync(process.execPath, [tool], opts).status).toBe(2);
      expect(spawnSync(process.execPath, [tool, "docs/device-gui/api/device-api.openapi.yaml", "--review"], opts).status).toBe(2);
      expect(spawnSync(process.execPath, [tool, "missing.yaml"], opts).status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("angular-boundary-check holds a change to the approved Reuse / Append-only lists", () => {
  const git = (cwd: string, ...args: string[]) => {
    const r = spawnSync("git", args, { cwd, encoding: "utf-8" });
    if (r.status !== 0) throw new Error(r.stderr);
    return r.stdout;
  };
  const setup = () => {
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-boundary-"));
    const write = (rel: string, text: string) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    };
    write("src/app/core/api/api-client.ts", "export class ApiClient {}\n");
    write("src/app/app-routing.module.ts", "const routes = [\n  { path: '', component: HomeComponent },\n  { path: '**', redirectTo: '' },\n];\n");
    write("package.json", '{ "dependencies": { "@angular/core": "~12.2.0" } }\n');
    write(
      "aidlc/spaces/default/memory/project.md",
      "## 境界（判断 D-05）\n\n- Reuse（変更しない）: `src/app/core/**`, `src/app/shared/**`\n- Append-only（追記だけ）: `src/app/app-routing.module.ts`\n",
    );
    git(dir, "init", "-q");
    git(dir, "-c", "user.email=t@example.com", "-c", "user.name=t", "add", "-A");
    git(dir, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "base");
    return { dir, write };
  };
  const run = (dir: string, ...args: string[]) =>
    spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "angular-boundary-check.ts"), ...args], {
      timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
      encoding: "utf-8",
      env: { ...process.env, AIDLC_PROJECT_DIR: dir },
    });

  test("parses the project.md bullets and a Change Impact Map, and flags placeholders", () => {
    const b = parseBoundaries(
      [
        "- Reuse（変更しない）: `<src/app/core/**>`, `src/app/shared/**`",
        "| Reuse | src/app/core/api/api-client.ts, src/app/shared/ui/confirm-dialog/** … | import only; no edit |",
        "| Append-only | src/app/app-routing.module.ts（ルート 1 行）, src/app/core/menu/menu-items.ts（1 項目） | add lines |",
        "| Delete | （無し） | — |",
      ].join("\n"),
    );
    expect(b.reuse).toEqual(["src/app/shared/**", "src/app/core/api/api-client.ts", "src/app/shared/ui/confirm-dialog/**"]);
    expect(b.appendOnly).toEqual(["src/app/app-routing.module.ts", "src/app/core/menu/menu-items.ts"]);
    expect(b.unfilled).toEqual(["Reuse: <src/app/core/**>"]);
    expect(globToRegExp("src/app/core/**").test("src/app/core/api/x.ts")).toBe(true);
    expect(globToRegExp("src/app/core").test("src/app/core/api/x.ts")).toBe(true);
    expect(globToRegExp("src/*.ts").test("src/app/x.ts")).toBe(false);
  });

  test("a clean append passes; an edited Reuse file, a removed Append-only line and a new Reuse file are errors", () => {
    const { dir, write } = setup();
    try {
      write("src/app/app-routing.module.ts", "const routes = [\n  { path: '', component: HomeComponent },\n  { path: 'dashboard', loadChildren: () => import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule) },\n  { path: '**', redirectTo: '' },\n];\n");
      write("src/app/features/dashboard/dashboard.module.ts", "export class DashboardModule {}\n");
      const ok = run(dir);
      expect(ok.status, ok.stdout + ok.stderr).toBe(0);
      write("src/app/core/api/api-client.ts", "export class ApiClient { x = 1; }\n");
      write("src/app/core/api/extra.ts", "export const y = 1;\n");
      write("src/app/app-routing.module.ts", "const routes = [\n  { path: 'dashboard', component: DashboardComponent },\n  { path: '**', redirectTo: '' },\n];\n");
      write("package.json", '{ "dependencies": { "@angular/core": "~13.0.0" } }\n');
      const bad = run(dir);
      expect(bad.status).toBe(1);
      expect(bad.stdout).toContain("ERROR src/app/core/api/api-client.ts: Reuse (src/app/core/**): changed");
      expect(bad.stdout).toContain("ERROR src/app/core/api/extra.ts: Reuse (src/app/core/**): changed");
      expect(bad.stdout).toContain("ERROR src/app/app-routing.module.ts: Append-only (src/app/app-routing.module.ts): 1 line(s) removed or changed");
      expect(bad.stdout).toContain("WARNING package.json: a dependency manifest changed");
      expect(run(dir, "--base", "no-such-ref").status).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("angular-as-is-scan lists what a code-only graph misses and checks the P1 records name it", () => {
  const setup = () => {
    const dir = mkdtempSync(join(tmpdir(), "aidlc-angular-asis-"));
    const write = (rel: string, text: string) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    };
    write("angular.json", JSON.stringify({ projects: { app: { root: "", sourceRoot: "src" } } }));
    write(
      "src/app/app-routing.module.ts",
      [
        "import { NgModule } from '@angular/core';",
        "import { RouterModule, Routes } from '@angular/router';",
        "const routes: Routes = [",
        "  { path: '', component: HomeComponent },",
        "  { path: 'settings', component: SettingsComponent, children: [{ path: 'net', component: NetComponent }] },",
        "  { path: 'dashboard', loadChildren: () => import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule) },",
        "  // { path: 'old', component: OldComponent },",
        "  { path: '**', redirectTo: '' },",
        "];",
        "@NgModule({ imports: [RouterModule.forRoot(routes)], exports: [RouterModule] })",
        "export class AppRoutingModule {}",
      ].join("\n"),
    );
    write("src/app/app.module.ts", "@NgModule({ declarations: [AppComponent, StatusLedComponent, LegacyGaugeComponent], bootstrap: [AppComponent] })\nexport class AppModule {}\n");
    write("src/app/app.component.ts", "@Component({ selector: 'app-root', templateUrl: './app.component.html' })\nexport class AppComponent {}\n");
    write("src/app/app.component.html", "<app-status-led></app-status-led>\n<!-- <app-legacy-gauge></app-legacy-gauge> -->\n<router-outlet></router-outlet>\n");
    write("src/app/shared/status-led.component.ts", "@Component({ selector: 'app-status-led', template: '<span></span>' })\nexport class StatusLedComponent {}\n");
    write("src/app/shared/legacy-gauge.component.ts", "@Component({\n  selector: 'app-legacy-gauge',\n  templateUrl: './legacy-gauge.component.html',\n})\nexport class LegacyGaugeComponent {}\n");
    write(
      "src/app/home/home.component.ts",
      [
        "@Component({ selector: 'app-home', templateUrl: './home.component.html' })",
        "export class HomeComponent {",
        "  constructor(private readonly dialog: MatDialog, private readonly http: HttpClient, private api: ApiClient) {}",
        "  stop() { this.dialog.open(ConfirmStopComponent, { data: {} }); }",
        "  load() { return this.http.get<Status>('/api/v1/device/status'); }",
        "  save() { return this.api.post('/api/v1/x', {}); }",
        "}",
      ].join("\n"),
    );
    write("src/app/home/home.component.spec.ts", "it('x', () => { http.get('/y'); });\n");
    return { dir, write };
  };

  test("finds routes, a dialog, a component nothing names and direct HTTP calls, with their places", () => {
    const { dir } = setup();
    try {
      const scan = scanAngular(dir, ["ApiClient"]);
      expect(scan.routes.map((r) => `${r.path}=${r.component ?? r.loadChildren ?? `->${r.redirectTo}`}@${r.line}`)).toEqual([
        "=HomeComponent@4",
        "settings=SettingsComponent@5",
        "net=NetComponent@5",
        "dashboard=./features/dashboard/dashboard.module@6",
        "**=->@8",
      ]);
      expect(scan.dialogs).toEqual([{ file: "src/app/home/home.component.ts", line: 4, component: "ConfirmStopComponent" }]);
      expect(scan.unreferenced.map((c) => c.name)).toEqual(["LegacyGaugeComponent"]);
      expect(scan.http.map((h) => `${h.method} ${h.via} ${h.file}:${h.line}`)).toEqual(["GET http src/app/home/home.component.ts:5", "POST api src/app/home/home.component.ts:6"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("--check names what the P1 records leave out, and passes once they name it", () => {
    const { dir, write } = setup();
    const run = (...args: string[]) =>
      spawnSync(process.execPath, [join(PLUGIN_ROOT, "tools", "angular-as-is-scan.ts"), ...args], {
        timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
        encoding: "utf-8",
        env: { ...process.env, AIDLC_PROJECT_DIR: dir },
      });
    try {
      write("codekb/screens.md", "HomeComponent, SettingsComponent, NetComponent, dashboard.module\n");
      const missing = run("--wrapper", "ApiClient", "--check", "codekb");
      expect(missing.status).toBe(1);
      expect(missing.stdout).toContain("dialog ConfirmStopComponent opened at src/app/home/home.component.ts:4");
      expect(missing.stdout).toContain("unreferenced component LegacyGaugeComponent");
      expect(missing.stdout).toContain("direct HTTP call GET via http at src/app/home/home.component.ts:5");
      write("codekb/reuse.md", "ConfirmStopComponent (dialog). LegacyGaugeComponent: dead. Direct HTTP in src/app/home/home.component.ts\n");
      const ok = run("--wrapper", "ApiClient", "--check", "codekb");
      expect(ok.status, ok.stdout).toBe(0);
      expect(run("--check").status).toBe(2);
      const md = run("--out", "scan.md");
      expect(md.status).toBe(0);
      expect(readFileSync(join(dir, "scan.md"), "utf-8")).toContain("| `dashboard` | lazy: ./features/dashboard/dashboard.module |");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("angular plugin composed into a Claude install", () => {
  let tmp = "";
  let project = "";

  beforeAll(() => {
    if (!existsSync(PLUGIN_DIST)) throw new Error(`run bun scripts/package.ts first: ${PLUGIN_DIST} is missing`);
    tmp = mkdtempSync(join(tmpdir(), "aidlc-angular-compose-"));
    project = join(tmp, "project");
    mkdirSync(project, { recursive: true });
    cpSync(CLAUDE_DIST, join(project, ".claude"), { recursive: true });
    cpSync(MEMORY_DIST, join(project, "aidlc"), { recursive: true });
    const compose = spawnSync(process.execPath, [join(PLUGIN_DIST, "hooks", "compose.ts")], {
      timeout: remainingOperationTimeoutMs(NATIVE_STARTUP_TIMEOUT_MS),
      cwd: project,
      encoding: "utf-8",
      env: {
        ...process.env,
        CLAUDE_PLUGIN_ROOT: PLUGIN_DIST,
        CLAUDE_PROJECT_DIR: project,
        AIDLC_HARNESS_DIR: ".claude",
      },
    });
    if (compose.status !== 0) throw new Error(`angular compose failed: ${compose.stderr ?? compose.stdout}`);
  });

  afterAll(() => {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  });

  test("the sensors, their scripts and the knowledge land in the install", () => {
    const claude = join(project, ".claude");
    expect(existsSync(join(claude, "sensors", "aidlc-angular-test-integrity.md"))).toBe(true);
    expect(existsSync(join(claude, "sensors", "aidlc-angular-acceptance-gate.md"))).toBe(true);
    expect(existsSync(join(claude, "sensors", "aidlc-angular-ui-bindings.md"))).toBe(true);
    for (const helper of ["angular-bindings-lib.ts", "angular-cases-lib.ts", "angular-xlsx.ts", "angular-cases.ts", "angular-bindings-check.ts", "angular-device-lib.ts", "angular-device-check.ts", "angular-openapi-lib.ts", "angular-openapi-check.ts"]) {
      expect(existsSync(join(claude, "tools", helper))).toBe(true);
    }
    for (const tool of SENSOR_TOOLS) expect(existsSync(join(claude, "tools", tool))).toBe(true);
    expect(existsSync(join(claude, "knowledge", "aidlc-developer-agent", "angular-implementation-guide.md"))).toBe(true);
    expect(existsSync(join(claude, "knowledge", "aidlc-quality-agent", "angular-acceptance-gate-guide.md"))).toBe(true);
  });

  test("the stage graph binds the sensors to their stages", () => {
    const graph = JSON.parse(
      readFileSync(join(project, ".claude", "tools", "data", "stage-graph.json"), "utf-8"),
    ) as Array<{ slug: string; sensors?: string[] }> | { stages?: Array<{ slug: string; sensors?: string[] }> };
    const stages = Array.isArray(graph) ? graph : (graph.stages ?? []);
    const sensorsOf = (slug: string) => stages.find((s) => s.slug === slug)?.sensors ?? [];
    expect(sensorsOf("code-generation")).toEqual(expect.arrayContaining(["angular-test-integrity", "angular-ui-bindings"]));
    expect(sensorsOf("functional-design")).toContain("angular-ui-bindings");
    expect(sensorsOf("build-and-test")).toEqual(
      expect.arrayContaining(["angular-test-integrity", "angular-acceptance-gate"]),
    );
  });

  test("every angular step lands before its target stage's Completion Handoff", () => {
    const stagesDir = join(project, ".claude", "aidlc-common", "stages");
    const composed = walkMarkdownFiles(stagesDir).filter((file) => readFileSync(file, "utf-8").includes("(angular):"));
    expect(composed.length).toBe(4);
    const late: string[] = [];
    for (const file of composed) {
      const text = readFileSync(file, "utf-8").replace(/\r\n/g, "\n");
      const handoff = text.search(/^### Step \d+: Completion Handoff\b/m);
      expect(handoff, file).toBeGreaterThan(-1);
      for (const step of text.matchAll(/^### Step[^\n]*\(angular\):[^\n]*$/gm)) {
        if ((step.index ?? 0) > handoff) late.push(`${file.slice(stagesDir.length + 1)}: ${step[0]}`);
      }
    }
    expect(late).toEqual([]);
  });

  test("the team rules carry the plugin's section", () => {
    const team = walkMarkdownFiles(join(project, "aidlc"))
      .filter((file) => file.endsWith("team.md"))
      .map((file) => readFileSync(file, "utf-8"))
      .join("\n");
    expect(team).toContain("Angular house rules");
  });
});

describe("regression guards for multi-persona review issues #25-#28", () => {
  test("acceptance-gate refuses source:none bypass and empty sources when cases exist (#25)", () => {
    const tmp = mkdtempSync(join(tmpdir(), "aidlc-gate-bypass-"));
    try {
      const stageDir = join(tmp, "aidlc", "intents", "i1", "construction", "build-and-test");
      mkdirSync(stageDir, { recursive: true });
      const summary = join(stageDir, "build-and-test-summary.md");
      writeFileSync(summary, "# summary\n");
      const cases = [{ id: "ST-1", title: "check", expectedUi: ["ok"] }];
      writeFileSync(
        join(stageDir, "angular-acceptance-cases.json"),
        JSON.stringify({ sources: [], casesSha256: hashCases(cases as never), cases }),
      );
      writeFileSync(
        join(stageDir, "angular-acceptance-results.json"),
        JSON.stringify({ source: "none", tests: [{ title: "[ST-1] ok", status: "passed" }] }),
      );
      const tool = join(PLUGIN_ROOT, "tools", "aidlc-sensor-angular-acceptance-gate.ts");
      const run = spawnSync("bun", [tool, "--stage", "build-and-test", "--output-path", summary], {
        env: { ...process.env, AIDLC_PROJECT_DIR: tmp },
        encoding: "utf-8",
      });
      expect(run.status).toBe(0);
      const out = JSON.parse(run.stdout) as { pass: boolean; findings: { message: string }[] };
      expect(out.pass).toBe(false);
      const joined = out.findings.map((f) => f.message).join("\n");
      expect(joined).toContain('cannot be used');
      expect(joined).toContain("no valid case sources");
      expect(joined).toContain("Playwright's JSON reporter");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("globToRegExp matches files under trailing-slash directory patterns (#25)", () => {
    const re = globToRegExp("src/app/core/");
    expect(re.test("src/app/core/api.service.ts")).toBe(true);
    expect(re.test("src/app/core/sub/token.ts")).toBe(true);
    expect(re.test("src/app/core-extra/api.ts")).toBe(false);
  });

  test("test-integrity handles regex literals, blanked rules, multiline bypasses, and non-expect catch (#25)", () => {
    const tmp = mkdtempSync(join(tmpdir(), "aidlc-ti-reg-"));
    try {
      writeFileSync(
        join(tmp, "clean.spec.ts"),
        [
          "it('valid regex and setup catch', async () => {",
          "  const msg = 'do not use waitForTimeout(100) or force: true';",
          "  const val = await Promise.reject('x').catch(() => 'fallback')",
          "  expect(val).toBe('fallback')",
          "  expect('https://example.invalid/a/*b').toMatch(/https?:\\/\\/a\\/\\*b/);",
          "  expect(msg).toContain('waitForTimeout');",
          "});",
        ].join("\n"),
      );
      const clean = scanProject(tmp);
      expect(clean.findings).toEqual([]);

      writeFileSync(
        join(tmp, "sneaky.spec.ts"),
        [
          "test",
          "  .skip('multiline skip', () => { expect(1).toBe(1); });",
          "it('guarded early return', () => {",
          "  if (true) { return; }",
          "  expect(1).toBe(2);",
          "});",
        ].join("\n"),
      );
      const sneaky = scanProject(tmp);
      const msgs = sneaky.findings.map((f) => f.message).join("\n");
      expect(msgs).toContain(".skip");
      expect(msgs).toContain("return before the assertions");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("applyMap reports conflict when best match already carries another data-ui-id (#25)", () => {
    const original = `<body><button data-ui-id="start-button" class="primary">運転開始</button></body>`;
    const map = recordMap(original, "dashboard.html");
    const replaced = `<body><button data-ui-id="other-id" class="primary">運転開始</button></body>`;
    const applied = applyMap(replaced, map);
    expect(applied.conflicts.length).toBe(1);
    expect(applied.conflicts[0].id).toBe("start-button");
    expect(applied.conflicts[0].message).toContain('data-ui-id="other-id"');
  });

  test("matchCases does not mark not-sent safety perspectives covered by unrelated cases (#25)", () => {
    const doc = parseYaml(`
openapi: 3.0.3
paths:
  /api/v1/device/setpoint:
    put:
      operationId: putSetpoint
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                setpoint: { type: number }
      responses:
        '200': { description: ok }
`);
    const ops = new Map(operationsOf(doc, "api.yaml").map((o) => [o.operationId, o]));
    const raw = parseYaml(`
screens:
  dash:
    elements:
      setpoint-input:
        kind: input
        bind: body.setpoint
        validate: "20..80"
      setpoint-apply:
        kind: button
        on:
          press:
            call: putSetpoint
`);
    const perspectives = generatePerspectives({ tables: [{ file: "dash.yaml", raw }], model: null, operations: ops });
    const invalidP = perspectives.find((p) => p.id === "BT-setpoint-input-invalid");
    expect(invalidP).toBeDefined();
    matchCases(
      perspectives,
      [{ id: "ST-UNRELATED", uiRefs: ["setpoint-input"], expectedUi: ["@setpoint-input に「40」"], expectedApi: [] }],
      null,
      ops,
      [{ file: "dash.yaml", raw }],
    );
    expect(invalidP?.cases).toEqual([]);
  });

  test("propertiesOf and requiredOf terminate on cyclic OpenAPI $ref schemas (#25)", () => {
    const cyclic = {
      components: {
        schemas: {
          Node: {
            type: "object",
            required: ["id"],
            properties: { id: { type: "string" } },
            allOf: [{ $ref: "#/components/schemas/Node" }],
          },
        },
      },
    };
    const props = propertiesOf(cyclic, { $ref: "#/components/schemas/Node" });
    const req = requiredOf(cyclic, { $ref: "#/components/schemas/Node" });
    expect(props.has("id")).toBe(true);
    expect(req).toContain("id");
  });

  test("checkDevice opFor prefers literal OpenAPI path over parameterized path (#25)", () => {
    const tmp = mkdtempSync(join(tmpdir(), "aidlc-opfor-"));
    try {
      writeFileSync(
        join(tmp, "api.yaml"),
        `openapi: 3.0.3
paths:
  /api/v1/status:
    get:
      operationId: getStatus
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                type: object
                properties:
                  state: { type: string }
  /api/v1/runs/{id}:
    post:
      operationId: updateRun
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                otherField: { type: string }
      responses:
        '200': { description: ok }
  /api/v1/runs/active:
    post:
      operationId: startActiveRun
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                mode: { type: string }
      responses:
        '200': { description: ok }
`,
      );
      writeFileSync(
        join(tmp, "model.yaml"),
        `device: test
apiSpecs: [api.yaml]
state:
  values: [idle, running]
  source: { call: getStatus, path: $.state, poll: 1s }
  staleAfter: 3s
commands:
  startActiveRun:
    allowedIn: [idle]
    confirm: none
    safety: [SAF-001]
safety:
  SAF-001: { kind: other, statement: active run check }
timing:
  requestTimeout: 5s
`,
      );
      const res = checkDevice({
        model: parseYaml(readFileSync(join(tmp, "model.yaml"), "utf-8")),
        projectDir: tmp,
        modelFile: join(tmp, "model.yaml"),
        bindings: [],
        cases: { cases: [{ id: "ST-1", requirements: ["SAF-001"], expectedApi: [{ method: "POST", path: "/api/v1/runs/active", body: { mode: "auto" } }] }] },
      });
      expect(res.result.findings).toEqual([]);
      expect(res.result.warnings.some((w) => w.message.includes("startActiveRun"))).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("angular-mcp-config handles CRLF Codex TOML, quoted headers, Copilot and opencode targets, and localCliEntry (#26)", () => {
    const crlf = '[mcp_servers."angular-cli"]\r\ncommand = "npx"\r\nargs = ["--no-install", "ng", "mcp", "--read-only", "--local-only"]\r\n';
    const parsed = codexTable(crlf);
    expect(parsed?.entry).toEqual({ command: "npx", args: ["--no-install", "ng", "mcp", "--read-only", "--local-only"] });

    // Copilot and opencode share `.aidlc`; the harness name tells them apart, and
    // Copilot CLI reads the project's .mcp.json (VS Code's .vscode/mcp.json is not read).
    expect(configTarget(".github")).toBeNull();
    expect(configTarget(".opencode")).toBeNull();
    const ghTarget = configTarget(".aidlc", "copilot");
    const ocTarget = configTarget(".aidlc", "opencode");
    expect(ghTarget).toEqual({ kind: "json-mcpServers", path: ".mcp.json" });
    expect(ocTarget).toEqual({ kind: "opencode-json", path: "opencode.json" });
    expect(configTarget(".aidlc")).toEqual(ocTarget);
    if (!ghTarget || !ocTarget) throw new Error("expected targets");

    const tmp = mkdtempSync(join(tmpdir(), "aidlc-mcp-schemas-"));
    try {
      mkdirSync(join(tmp, ".aidlc", "tools", "data"), { recursive: true });
      writeFileSync(join(tmp, ".aidlc", "tools", "data", "harness.json"), JSON.stringify({ name: "copilot", harnessDir: ".aidlc" }));
      expect(harnessNameOf(tmp, ".aidlc", {})).toBe("copilot");
      expect(harnessNameOf(tmp, ".aidlc", { AIDLC_HARNESS_NAME: "opencode" })).toBe("opencode");
      expect(harnessNameOf(tmp, ".claude", {})).toBeUndefined();

      writeFileSync(join(tmp, ".mcp.json"), JSON.stringify({ mcpServers: { "angular-cli": { command: "npx", args: ["--no-install", "ng", "mcp", "--read-only", "--local-only"] } } }));
      const copilot = currentEntry(tmp, ghTarget);
      expect(copilot.present).toBe(true);
      expect(copilot.entry?.command).toBe("npx");

      writeFileSync(
        join(tmp, "opencode.json"),
        JSON.stringify({ mcp: { "angular-cli": { type: "local", command: ["npx", "--no-install", "ng", "mcp", "--read-only", "--local-only"] } } }),
      );
      const oc = currentEntry(tmp, ocTarget);
      expect(oc.present).toBe(true);
      expect(oc.entry).toEqual({ command: "npx", args: ["--no-install", "ng", "mcp", "--read-only", "--local-only"] });

      const ngBin = join(tmp, "offline-cli", "node_modules", "@angular", "cli", "bin", "ng.js");
      mkdirSync(dirname(ngBin), { recursive: true });
      writeFileSync(ngBin, "// ng stub\n");
      expect(localCliEntry(join(tmp, "offline-cli"))).toBe(ngBin);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("angular-env recognizes Angular 22, Nx, external Vitest, and acceptance/ Playwright (#26)", () => {
    const tmp = mkdtempSync(join(tmpdir(), "aidlc-env-22-"));
    try {
      writeFileSync(join(tmp, "nx.json"), JSON.stringify({}));
      writeFileSync(
        join(tmp, "package.json"),
        JSON.stringify({
          dependencies: { "@angular/core": "^22.0.0" },
          devDependencies: { typescript: "~6.0.2", vitest: "^3.0.0" },
        }),
      );
      mkdirSync(join(tmp, "acceptance"), { recursive: true });
      writeFileSync(join(tmp, "acceptance", "playwright.config.ts"), "export default {};\n");
      const env = inspect(tmp, { nodeOnPath: () => "v22.22.3" });
      expect(env.angularWorkspace).toBe(true);
      expect(env.angular.major).toBe(22);
      expect(env.node.requiredSource).toBe("Angular compatibility table");
      expect(env.node.onPathFits).toBe(true);
      expect(env.typescript.fits).toBe(true);
      expect(env.tests.unit).toContain("Vitest");
      expect(env.tests.e2e).toBe("Playwright");
      expect(env.features.every((f) => f.available)).toBe(true);
      expect(env.warnings).toEqual([]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("angular-env: Angular 22 needs TypeScript 6.0; takeUntilDestroyed is used from 19 and toSignal from 20, when each became stable", () => {
    const tmp = mkdtempSync(join(tmpdir(), "aidlc-env-versions-"));
    const at = (core: string, typescript: string) => {
      writeFileSync(join(tmp, "angular.json"), JSON.stringify({ projects: {} }));
      writeFileSync(join(tmp, "package.json"), JSON.stringify({ dependencies: { "@angular/core": core }, devDependencies: { typescript } }));
      return inspect(tmp, { nodeOnPath: () => "v24.15.0" });
    };
    const feature = (env: ReturnType<typeof inspect>, id: string) => env.features.find((f) => f.id === id)?.available;
    try {
      const old = at("^22.0.0", "~5.9.3");
      expect(old.typescript.required).toBe(">=6.0.0 <6.1.0");
      expect(old.typescript.fits).toBe(false);
      expect(old.warnings.some((w) => w.includes("TypeScript 5.9.3"))).toBe(true);
      expect(at("^22.0.0", "~6.0.2").typescript.fits).toBe(true);

      const v19 = at("^19.2.0", "~5.8.0");
      expect(feature(v19, "takeUntilDestroyed")).toBe(true);
      expect(feature(v19, "rxjsInterop")).toBe(false);
      const v20 = at("^20.0.0", "~5.8.0");
      expect(feature(v20, "rxjsInterop")).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("device-gui-checks.sh respects empty DEVICE_GUI_SPECS= and runs example with AIDLC_TOOLS_DIR (#28)", () => {
    const tmp = mkdtempSync(join(tmpdir(), "aidlc-checks-sh-"));
    try {
      const exampleDocs = join(PLUGIN_ROOT, "..", "..", "docs", "angular", "device-gui", "example", "docs", "device-gui");
      const script = join(PLUGIN_ROOT, "..", "..", "docs", "angular", "device-gui", "kit", "templates", "ci", "device-gui-checks.sh");
      cpSync(exampleDocs, join(tmp, "docs", "device-gui"), { recursive: true });
      // Existing Angular projects always have src/; DEVICE_GUI_SPECS= must NOT fall back to src e2e.
      mkdirSync(join(tmp, "src"), { recursive: true });
      const run = spawnSync("bash", [script], {
        cwd: tmp,
        env: {
          ...process.env,
          AIDLC_TOOLS_DIR: join(PLUGIN_ROOT, "tools"),
          DEVICE_GUI_SPECS: "",
        },
        encoding: "utf-8",
      });
      expect(run.status).toBe(0);
      expect(run.stdout).toContain("結果: エラーなし（上の未確認を除く）");
      expect(run.stdout).toContain("DEVICE_GUI_SPECS");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
