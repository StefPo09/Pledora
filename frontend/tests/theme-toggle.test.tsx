// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeToggle } from "@/components/theme-toggle";
import { THEME_KEY } from "@/lib/theme";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(cleanup);

const radio = (name: string) => screen.getByRole("radio", { name }) as HTMLButtonElement;

describe("ThemeToggle", () => {
  it("is an accessible radio group with System selected by default", () => {
    render(<ThemeToggle />);
    expect(screen.getByRole("radiogroup", { name: "Color theme" })).toBeTruthy();
    expect(radio("System").getAttribute("aria-checked")).toBe("true");
    expect(radio("Light").getAttribute("aria-checked")).toBe("false");
    expect(radio("Dark").getAttribute("aria-checked")).toBe("false");
  });

  it("switches to dark, remembers it and updates the page", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(radio("Dark"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(radio("Dark").getAttribute("aria-checked")).toBe("true");
    expect(radio("System").getAttribute("aria-checked")).toBe("false");
  });

  it("switches to light, then back to following the system", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(radio("Light"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    await user.click(radio("System"));
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("shows a previously saved choice", async () => {
    localStorage.setItem(THEME_KEY, "light");
    render(<ThemeToggle />);
    expect(radio("Light").getAttribute("aria-checked")).toBe("true");
  });

  it("keeps several toggles on the page in sync", async () => {
    const user = userEvent.setup();
    render(<><ThemeToggle /><ThemeToggle /></>);
    await user.click(screen.getAllByRole("radio", { name: "Dark" })[0]!);
    expect(screen.getAllByRole("radio", { name: "Dark" }).map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "true"]);
  });

  it("updates when another tab changes the theme", async () => {
    render(<ThemeToggle />);
    act(() => {
      localStorage.setItem(THEME_KEY, "dark");
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_KEY, newValue: "dark" }));
    });
    expect(radio("Dark").getAttribute("aria-checked")).toBe("true");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});
