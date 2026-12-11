import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");

const block = (re: RegExp): Record<string, string> => {
  const m = re.exec(css);
  if (!m?.[1]) throw new Error(`CSS block not found: ${re}`);
  return Object.fromEntries([...m[1].matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((x) => [x[1]!, x[2]!.toLowerCase()]));
};

const light = block(/:root\s*\{([^}]*)\}/);
const darkSystem = block(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/);
const darkManual = block(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe("theme tokens", () => {
  it("define the same set of tokens in light and dark", () => {
    expect(Object.keys(darkSystem).sort()).toEqual(Object.keys(light).sort());
    expect(Object.keys(light)).toEqual(expect.arrayContaining(["bg", "bg-2", "surface", "accent", "accent-contrast", "fg", "muted", "border", "danger", "success", "warning"]));
  });

  it("system-dark and manual-dark blocks are identical (they must never drift)", () => {
    expect(darkManual).toEqual(darkSystem);
  });

  it("dark theme uses the product palette", () => {
    expect(darkManual).toMatchObject({ bg: "#101820", "bg-2": "#172330", surface: "#1c2937", accent: "#38bdf8", fg: "#f8fafc", muted: "#94a3b8", border: "#334155" });
  });

  const themes = { light, dark: darkManual };
  const textOnSurfaces: [string, number][] = [["fg", 4.5], ["muted", 4.5], ["accent", 4.5], ["danger", 4.5], ["success", 4.5], ["warning", 4.5]];
  for (const [name, t] of Object.entries(themes)) {
    describe(`${name} theme contrast (WCAG AA, 4.5:1 for text)`, () => {
      for (const surface of ["bg", "bg-2", "surface"]) {
        for (const [token, min] of textOnSurfaces) {
          it(`${token} on ${surface}`, () => {
            expect(contrast(t[token]!, t[surface]!)).toBeGreaterThanOrEqual(min);
          });
        }
      }
      it("button text on the accent colour", () => {
        expect(contrast(t["accent-contrast"]!, t.accent!)).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
});

describe("source hygiene", () => {
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(f) ? [p] : [];
    });
  }
  it("never uses Tailwind's dark: variant (it would ignore the manual toggle)", () => {
    const offenders = walk(path.join(root, "src"))
      .filter((f) => !f.endsWith("globals.css"))
      .filter((f) => /(^|[\s"'`])dark:/m.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual([]);
  });
  it("does not hard-code status colours that bypass the theme tokens", () => {
    const offenders = walk(path.join(root, "src"))
      .filter((f) => /(text|border|bg)-(emerald|amber|red-[1-5]00)\b/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual([]);
  });
});
