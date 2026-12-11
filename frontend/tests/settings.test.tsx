// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { makeApi, ORG_ID, org } from "./helpers/fixtures";

const h = vi.hoisted(() => ({ api: {} as Record<string, ReturnType<typeof vi.fn>> }));
vi.mock("@/lib/api-client", () => ({ getApi: () => h.api }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/dashboard/settings" }));
vi.mock("@/lib/supabase/browser", () => ({ getBrowserSupabase: () => ({ auth: { signOut: vi.fn(async () => ({})) } }) }));

import { SessionProvider } from "@/components/dashboard/session-provider";
import { SettingsForm } from "@/components/dashboard/settings-form";

type Role = "OWNER" | "ADMIN" | "MEMBER";
async function renderAs(role: Role) {
  const api = makeApi(role, { orgs: [org(role, { description: "We build robots", website: "https://robots.example" })] });
  h.api = api as unknown as typeof h.api;
  render(<SessionProvider><SettingsForm /></SessionProvider>);
  await screen.findByRole("heading", { name: "Organization settings" });
  return api;
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("organization settings", () => {
  it("lets the owner edit, sending empty optional fields as null, then refreshes the organization", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    const name = (await screen.findByLabelText("Name")) as HTMLInputElement;
    expect(name.value).toBe("Robotics Club");
    expect((screen.getByLabelText("Website") as HTMLInputElement).value).toBe("https://robots.example");
    await user.clear(name);
    await user.type(name, "Robotics Society");
    await user.clear(screen.getByLabelText("Website"));
    await user.clear(screen.getByLabelText("Description"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(api.updateOrganization).toHaveBeenCalledWith(ORG_ID, { name: "Robotics Society", description: null, website: null });
    expect((await screen.findByRole("status")).textContent).toContain("Settings saved.");
    expect(api.me).toHaveBeenCalledTimes(2);
  });

  it("blocks invalid input before calling the API", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    const site = await screen.findByLabelText("Website");
    await user.clear(site);
    await user.type(site, "javascript:alert(1)");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText(/starting with https/)).toBeTruthy();
    const name = screen.getByLabelText("Name");
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Use at least 2 characters.")).toBeTruthy();
    expect(api.updateOrganization).not.toHaveBeenCalled();
  });

  it("shows server errors", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    api.updateOrganization.mockRejectedValueOnce(new ApiError(403, "forbidden", "x"));
    await user.click(await screen.findByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toContain("permission");
  });

  it.each(["ADMIN", "MEMBER"] as const)("%s sees read-only details and no form", async (role) => {
    const api = await renderAs(role);
    expect(await screen.findByText("Only owners can change these settings.")).toBeTruthy();
    expect(screen.getByText("We build robots")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(screen.queryByLabelText("Name")).toBeNull();
    await waitFor(() => expect(api.updateOrganization).not.toHaveBeenCalled());
  });
});
