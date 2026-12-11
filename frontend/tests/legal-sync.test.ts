import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BROWSER_STORAGE, LEGAL, missingLegalFields, PROCESSORS } from "@/content/legal";

/**
 * These tests fail when the code and the legal documents disagree, so the policies cannot silently go stale.
 * If one fails: update src/content/legal.ts, the Privacy Policy / Terms text, and docs/DATA_INVENTORY.md together.
 */
const frontendSrc = path.resolve(__dirname, "../src");
const backendSrc = path.resolve(__dirname, "../../backend/src");

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (f === "generated" || f === "node_modules") return [];
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs)$/.test(f) ? [p] : [];
  });
}
// legal.ts itself contains the detection patterns, so it must not count as "usage".
const sourceFiles = [...walk(frontendSrc), ...walk(backendSrc)].filter((f) => !f.endsWith(path.join("content", "legal.ts")));
const read = (f: string) => readFileSync(f, "utf8");

describe("providers named in the policies match what the code really uses", () => {
  for (const p of PROCESSORS) {
    const users = sourceFiles.filter((f) => p.detect.some((re) => re.test(read(f)))).map((f) => path.relative(path.resolve(__dirname, "../.."), f));
    if (p.status === "planned") {
      it(`${p.name} is listed as planned, so the code must not call it yet`, () => {
        expect(users, `${p.name} is used in code but the policy says it is only planned. Mark it active in legal.ts and update the Privacy Policy, Terms and docs/DATA_INVENTORY.md.`).toEqual([]);
      });
    } else {
      it(`${p.name} is listed as active, so the code must really use it`, () => {
        expect(users.length, `${p.name} is listed as active but nothing in the code uses it. Remove or correct the claim.`).toBeGreaterThan(0);
      });
    }
  }
});

describe("browser storage disclosed in the Privacy Policy matches the code", () => {
  const keysInCode = new Set(sourceFiles.flatMap((f) => [...read(f).matchAll(/["'`](pledora:[a-z-]+)["'`]/g)].map((m) => m[1]!)));
  const keysDisclosed = new Set(BROWSER_STORAGE.map((s) => s.key).filter((k) => k.startsWith("pledora:")));

  it("every pledora:* key the app uses is disclosed", () => {
    expect([...keysInCode].filter((k) => !keysDisclosed.has(k)), "Undisclosed storage key: add it to BROWSER_STORAGE in legal.ts").toEqual([]);
  });
  it("every disclosed key is really used", () => {
    expect([...keysDisclosed].filter((k) => !keysInCode.has(k)), "Stale disclosure: remove it from BROWSER_STORAGE").toEqual([]);
  });
  it("discloses the authentication cookie", () => {
    expect(BROWSER_STORAGE.some((s) => s.kind.startsWith("Cookie") && s.key.startsWith("sb-"))).toBe(true);
  });
  it("the code uses no other client-side storage we have not considered", () => {
    const uses = sourceFiles.filter((f) => /document\.cookie|indexedDB|sessionStorage/.test(read(f))).map((f) => path.relative(frontendSrc, f));
    expect(uses, "New cookie/IndexedDB/sessionStorage use: disclose it in BROWSER_STORAGE and the Privacy Policy").toEqual([]);
  });
});

describe("npm run check:legal", () => {
  const script = path.resolve(__dirname, "../scripts/check-legal.mjs");
  const run = (file?: string) => spawnSync("node", file ? [script, file] : [script], { encoding: "utf8" });
  const write = (obj: unknown) => {
    const f = path.join(mkdtempSync(path.join(tmpdir(), "legal-")), "legal.json");
    writeFileSync(f, JSON.stringify(obj));
    return f;
  };
  const full = { lastUpdated: "2026-12-10", legalReviewComplete: true, operator: { name: "A", address: "B", contactEmail: "c@d.org" }, governingLaw: "X", supervisoryAuthority: "Y", hostingProviders: "Z" };

  it("fails on the repository's current config and lists exactly what the app reports as missing", () => {
    const r = run();
    expect(r.status).toBe(1);
    const reported = r.stderr.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    expect(reported).toEqual(missingLegalFields(LEGAL));
  });
  it("passes when everything is filled in and reviewed", () => {
    const r = run(write(full));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("complete");
  });
  it("fails when only the lawyer review is outstanding, and for blank strings", () => {
    const r1 = run(write({ ...full, legalReviewComplete: false }));
    expect(r1.status).toBe(1);
    expect(r1.stderr).toContain("- legalReviewComplete");
    const r2 = run(write({ ...full, operator: { ...full.operator, name: "  " } }));
    expect(r2.status).toBe(1);
    expect(r2.stderr).toContain("- operator.name");
  });
});
