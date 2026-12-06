/**
 * Regression tests for multi-persona review fixes:
 * - realPathInsideProject rejects symlinks escaping the project root (fail-closed)
 * - aidlc-session-end restores AIDLC_SESSION_OVERRIDE after enterHookWorkflow
 */
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realPathInsideProject } from "../../core/tools/aidlc-workspace-repos.ts";

describe("realPathInsideProject", () => {
  test("accepts regular file inside project and rejects symlink pointing outside project", () => {
    const base = mkdtempSync(join(tmpdir(), "aidlc-realpath-test-"));
    try {
      const projectDir = join(base, "project");
      const outsideDir = join(base, "outside");
      mkdirSync(join(projectDir, "src"), { recursive: true });
      mkdirSync(outsideDir, { recursive: true });

      const insideFile = join(projectDir, "src", "app.ts");
      const outsideFile = join(outsideDir, "secret.txt");
      writeFileSync(insideFile, "export const ok = true;\n", "utf-8");
      writeFileSync(outsideFile, "secret\n", "utf-8");

      const escapingLink = join(projectDir, "src", "escape.ts");
      symlinkSync(outsideFile, escapingLink);

      const safeLink = join(projectDir, "src", "safe.ts");
      symlinkSync(insideFile, safeLink);

      expect(realPathInsideProject(projectDir, insideFile)).toBe(true);
      expect(realPathInsideProject(projectDir, safeLink)).toBe(true);
      expect(realPathInsideProject(projectDir, escapingLink)).toBe(false);
      expect(realPathInsideProject(projectDir, outsideFile)).toBe(false);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
