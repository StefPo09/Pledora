// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { makeApi, ORG_ID } from "./helpers/fixtures";

const h = vi.hoisted(() => ({ api: {} as Record<string, ReturnType<typeof vi.fn>>, router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({ getApi: () => h.api }));
vi.mock("next/navigation", () => ({ useRouter: () => h.router, usePathname: () => "/dashboard/sponsors/new" }));
vi.mock("@/lib/supabase/browser", () => ({ getBrowserSupabase: () => ({ auth: { signOut: vi.fn(async () => ({})) } }) }));

import { SessionProvider } from "@/components/dashboard/session-provider";
import { NewSponsor } from "@/components/sponsors/new-sponsor";

async function open(role: "OWNER" | "ADMIN" | "MEMBER" = "OWNER") {
  const api = makeApi(role);
  h.api = api as unknown as typeof h.api;
  render(<SessionProvider><NewSponsor /></SessionProvider>);
  return api;
}

beforeEach(() => {
  localStorage.clear();
  h.router.push.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("new sponsor form", () => {
  it("creates a sponsor with sensible defaults and opens its page", async () => {
    const user = userEvent.setup();
    const api = await open();
    await user.type(await screen.findByLabelText("Company name"), "  Acme SRL ");
    await user.click(screen.getByRole("button", { name: "Create sponsor" }));
    expect(api.createSponsor).toHaveBeenCalledWith(ORG_ID, {
      companyName: "Acme SRL", status: "PROSPECT", industry: null, website: null, email: null, phone: null, address: null, description: null, internalNotes: null,
    });
    await vi.waitFor(() => expect(h.router.push).toHaveBeenCalledWith("/dashboard/sponsors/new1"));
  });

  it("requires a name and rejects unsafe or malformed values before calling the API", async () => {
    const user = userEvent.setup();
    const api = await open();
    await user.click(await screen.findByRole("button", { name: "Create sponsor" }));
    expect(await screen.findByText("Enter the company name.")).toBeTruthy();
    await user.type(screen.getByLabelText("Company name"), "Acme");
    await user.type(screen.getByLabelText("Website"), "javascript:alert(1)");
    await user.type(screen.getByLabelText("General email"), "nope");
    await user.type(screen.getByLabelText("Phone"), "call me");
    await user.click(screen.getByRole("button", { name: "Create sponsor" }));
    expect(await screen.findByText(/starting with https/)).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText(/Use digits, spaces/)).toBeTruthy();
    expect(api.createSponsor).not.toHaveBeenCalled();
  });

  it.each([
    [new ApiError(402, "plan_limit", "x"), "limit has been reached"],
    [new ApiError(409, "duplicate_sponsor", "x"), "already exists"],
  ])("shows the server's refusal in plain language (%#)", async (error, text) => {
    const user = userEvent.setup();
    const api = await open();
    api.createSponsor.mockRejectedValueOnce(error);
    await user.type(await screen.findByLabelText("Company name"), "Acme");
    await user.click(screen.getByRole("button", { name: "Create sponsor" }));
    expect((await screen.findByRole("alert")).textContent).toContain(text);
    expect(h.router.push).not.toHaveBeenCalled();
  });

  it("is not available to plain members", async () => {
    const api = await open("MEMBER");
    expect(await screen.findByText(/Only owners and administrators/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Create sponsor" })).toBeNull();
    expect(api.createSponsor).not.toHaveBeenCalled();
  });
});
