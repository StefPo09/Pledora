// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeApi, ORG_ID, sponsorList, sponsorSummary } from "./helpers/fixtures";

const h = vi.hoisted(() => ({ api: {} as Record<string, ReturnType<typeof vi.fn>>, router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({ getApi: () => h.api }));
vi.mock("next/navigation", () => ({ useRouter: () => h.router, usePathname: () => "/dashboard/sponsors" }));
vi.mock("@/lib/supabase/browser", () => ({ getBrowserSupabase: () => ({ auth: { signOut: vi.fn(async () => ({})) } }) }));

import { SessionProvider } from "@/components/dashboard/session-provider";
import { SponsorsList } from "@/components/sponsors/sponsors-list";

type Role = "OWNER" | "ADMIN" | "MEMBER";
async function renderAs(role: Role, opts: Parameters<typeof makeApi>[1] = {}) {
  const api = makeApi(role, opts);
  h.api = api as unknown as typeof h.api;
  render(<SessionProvider><SponsorsList /></SessionProvider>);
  return api;
}
const three = [
  sponsorSummary("s1", "Alpha Bank", { industry: "Finance", status: "ACTIVE", contactCount: 2, primaryContact: { name: "Maria Pop", email: "maria@alpha.example" } }),
  sponsorSummary("s2", "Bravo Foods", { status: "PROSPECT" }),
  sponsorSummary("s3", "Charlie Tech", { status: "FORMER", contactCount: 3 }),
];
const lastParams = (api: Awaited<ReturnType<typeof renderAs>>) => api.listSponsors.mock.calls.at(-1)![1];

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("sponsor list", () => {
  it("shows sponsors with status, primary contact and links to their pages", async () => {
    const api = await renderAs("OWNER", { sponsors: three });
    const link = await screen.findByRole("link", { name: "Alpha Bank" });
    expect(link.getAttribute("href")).toBe("/dashboard/sponsors/s1");
    expect(screen.getByText("Maria Pop")).toBeTruthy();
    expect(screen.getByText("Finance")).toBeTruthy();
    expect(screen.getByText("No contacts")).toBeTruthy(); // Bravo
    expect(screen.getByText("3 contacts")).toBeTruthy(); // Charlie has contacts but none primary
    expect(screen.getByText("3 sponsors", { exact: false })).toBeTruthy();
    expect(api.listSponsors).toHaveBeenCalledWith(ORG_ID, { q: "", status: undefined, sort: "companyName", order: "asc", page: 1, pageSize: 25 });
  });

  it("administrators can use it too", async () => {
    await renderAs("ADMIN", { sponsors: three });
    expect(await screen.findByRole("link", { name: "Bravo Foods" })).toBeTruthy();
  });

  it("plain members get an explanation and the API is never called", async () => {
    const api = await renderAs("MEMBER", { sponsors: three });
    expect(await screen.findByText(/Only owners and administrators/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "New sponsor" })).toBeNull();
    expect(api.listSponsors).not.toHaveBeenCalled();
  });

  it("searches after typing stops, resetting to the first page", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER", { sponsors: three });
    await screen.findByRole("link", { name: "Alpha Bank" });
    await user.type(screen.getByLabelText("Search"), "  acme ");
    await waitFor(() => expect(lastParams(api)).toMatchObject({ q: "acme", page: 1 }));
  });

  it("filters by status and changes the sort order", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER", { sponsors: three });
    await screen.findByRole("link", { name: "Alpha Bank" });
    await user.selectOptions(screen.getByLabelText("Status"), "ACTIVE");
    await waitFor(() => expect(lastParams(api)).toMatchObject({ status: "ACTIVE" }));
    await user.selectOptions(screen.getByLabelText("Sort by"), "Recently updated");
    await waitFor(() => expect(lastParams(api)).toMatchObject({ sort: "updatedAt", order: "desc", status: "ACTIVE" }));
  });

  it("walks through pages", async () => {
    const user = userEvent.setup();
    const api = makeApi("OWNER");
    api.listSponsors.mockImplementation(async (_o, p) => sponsorList(three, { total: 60, page: p?.page ?? 1 }));
    h.api = api as unknown as typeof h.api;
    render(<SessionProvider><SponsorsList /></SessionProvider>);
    expect(await screen.findByText(/Page 1 of 3/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Previous" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText(/Page 2 of 3/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText(/Page 3 of 3/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
    await user.selectOptions(screen.getByLabelText("Status"), "PAUSED"); // changing a filter returns to page 1
    await waitFor(() => expect(api.listSponsors.mock.calls.at(-1)![1]).toMatchObject({ page: 1, status: "PAUSED" }));
  });

  it("invites you to add the first sponsor when there are none", async () => {
    await renderAs("OWNER", { sponsors: [] });
    expect(await screen.findByText("No sponsors yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add a sponsor" }).getAttribute("href")).toBe("/dashboard/sponsors/new");
  });

  it("explains when filters match nothing and can clear them", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER", { sponsors: three });
    await screen.findByRole("link", { name: "Alpha Bank" });
    api.listSponsors.mockResolvedValue(sponsorList([]));
    await user.selectOptions(screen.getByLabelText("Status"), "PAUSED");
    expect(await screen.findByText("No sponsors match your filters")).toBeTruthy();
    api.listSponsors.mockResolvedValue(sponsorList(three));
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("link", { name: "Alpha Bank" })).toBeTruthy();
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("");
  });

  it("shows an error with a working retry", async () => {
    const user = userEvent.setup();
    const api = makeApi("OWNER", { sponsors: three });
    api.listSponsors.mockRejectedValueOnce(new Error("boom"));
    h.api = api as unknown as typeof h.api;
    render(<SessionProvider><SponsorsList /></SessionProvider>);
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't load your sponsors");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Alpha Bank" })).toBeTruthy();
  });
});
