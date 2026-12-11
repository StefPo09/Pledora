// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyTheme, getServerThemeSnapshot, getThemeSnapshot, parseTheme, readTheme, setTheme, subscribeTheme, themeInitScript, THEME_KEY, writeTheme,
} from "@/lib/theme";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(() => vi.restoreAllMocks());

describe("parseTheme", () => {
  it("accepts only light and dark, everything else follows the system", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    for (const v of ["system", "", "DARK", "<script>", null, undefined, 1, {}]) expect(parseTheme(v)).toBe("system");
  });
});

describe("applyTheme / readTheme / writeTheme", () => {
  it("sets and removes the data-theme attribute", () => {
    applyTheme("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    applyTheme("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    applyTheme("system");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
  it("stores explicit choices and clears the key for system", () => {
    writeTheme(localStorage, "dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(readTheme(localStorage)).toBe("dark");
    writeTheme(localStorage, "system");
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(readTheme(localStorage)).toBe("system");
  });
  it("ignores garbage in storage and survives a storage that throws", () => {
    localStorage.setItem(THEME_KEY, "javascript:alert(1)");
    expect(readTheme(localStorage)).toBe("system");
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); }, removeItem: () => { throw new Error("denied"); } };
    expect(readTheme(broken)).toBe("system");
    expect(() => writeTheme(broken, "dark")).not.toThrow();
  });
});

describe("pre-paint init script", () => {
  const run = () => new Function(themeInitScript)();
  it("applies a stored dark or light choice before React loads", () => {
    localStorage.setItem(THEME_KEY, "dark");
    run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    localStorage.setItem(THEME_KEY, "light");
    run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
  it("does nothing for system, unknown or hostile stored values", () => {
    for (const v of [null, "system", "purple", '"><script>alert(1)</script>']) {
      document.documentElement.removeAttribute("data-theme");
      if (v === null) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, v);
      run();
      expect(document.documentElement.hasAttribute("data-theme"), String(v)).toBe(false);
    }
  });
  it("never throws when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(run).not.toThrow();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
  it("agrees with the library for every valid value", () => {
    for (const v of ["light", "dark"] as const) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem(THEME_KEY, v);
      run();
      const viaScript = document.documentElement.getAttribute("data-theme");
      document.documentElement.removeAttribute("data-theme");
      applyTheme(readTheme(localStorage));
      expect(viaScript).toBe(document.documentElement.getAttribute("data-theme"));
    }
  });
});

describe("theme store", () => {
  it("setTheme persists, applies and notifies subscribers", () => {
    const cb = vi.fn();
    const off = subscribeTheme(cb);
    setTheme("dark");
    expect(getThemeSnapshot()).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    setTheme("light");
    expect(cb).toHaveBeenCalledTimes(1); // unsubscribed
  });
  it("follows changes made in another tab", () => {
    const cb = vi.fn();
    const off = subscribeTheme(cb);
    localStorage.setItem(THEME_KEY, "dark");
    window.dispatchEvent(new StorageEvent("storage", { key: THEME_KEY, newValue: "dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(cb).toHaveBeenCalled();
    cb.mockClear();
    window.dispatchEvent(new StorageEvent("storage", { key: "something-else" }));
    expect(cb).not.toHaveBeenCalled();
    off();
  });
  it("renders 'system' on the server so hydration is deterministic", () => {
    expect(getServerThemeSnapshot()).toBe("system");
  });
});
