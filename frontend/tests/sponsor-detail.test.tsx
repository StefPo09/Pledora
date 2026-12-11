// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { contact, makeApi, ORG_ID, sponsorDetail } from "./helpers/fixtures";

const h = vi.hoisted(() => ({ api: {} as Record<string, ReturnType<typeof vi.fn>>, router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({ getApi: () => h.api }));
vi.mock("next/navigation", () => ({ useRouter: () => h.router, usePathname: () => "/dashboard/sponsors/sp1", useParams: () => ({ sponsorId: "sp1" }) }));
vi.mock("@/lib/supabase/browser", () => ({ getBrowserSupabase: () => ({ auth: { signOut: vi.fn(async () => ({})) } }) }));

import { SessionProvider } from "@/components/dashboard/session-provider";
import { SponsorDetailView } from "@/components/sponsors/sponsor-detail";

type Role = "OWNER" | "ADMIN" | "MEMBER";
async function renderAs(role: Role, opts: Parameters<typeof makeApi>[1] = {}) {
  const api = makeApi(role, opts);
  h.api = api as unknown as typeof h.api;
  render(<SessionProvider><SponsorDetailView /></SessionProvider>);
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

describe("sponsor detail: viewing", () => {
  it("shows details, contacts with the primary marked, and activity", async () => {
    await renderAs("OWNER");
    expect(await screen.findByRole("heading", { name: "Acme SRL" })).toBeTruthy();
    expect(screen.getByText("Met at the spring fair")).toBeTruthy();
    expect(screen.getByText("Maria Pop")).toBeTruthy();
    expect(screen.getByText("Primary")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Contacts (2)" })).toBeTruthy();
    expect(screen.getByText(/Sponsor created/)).toBeTruthy();
    expect(screen.getByText("Nov 1, 2026, 09:00 UTC")).toBeTruthy();
  });

  it("links the website safely, and refuses to link an unsafe address", async () => {
    await renderAs("OWNER");
    const link = await screen.findByRole("link", { name: "https://acme.example" });
    expect(link.getAttribute("href")).toBe("https://acme.example/");
    expect(link.getAttribute("rel")).toContain("noopener");
    cleanup();
    await renderAs("OWNER", { sponsor: sponsorDetail({ website: "javascript:alert(1)" }) });
    await screen.findByRole("heading", { name: "Acme SRL" });
    expect(screen.queryByRole("link", { name: "javascript:alert(1)" })).toBeNull();
    expect(document.querySelector('a[href^="javascript:"]')).toBeNull();
  });

  it("denies plain members without calling the API", async () => {
    const api = await renderAs("MEMBER");
    expect(await screen.findByText(/Only owners and administrators/)).toBeTruthy();
    expect(api.getSponsor).not.toHaveBeenCalled();
  });

  it("says so when the sponsor does not exist, and offers retry on other failures", async () => {
    const user = userEvent.setup();
    const api = makeApi("OWNER");
    api.getSponsor.mockRejectedValueOnce(new ApiError(404, "not_found", "x"));
    h.api = api as unknown as typeof h.api;
    render(<SessionProvider><SponsorDetailView /></SessionProvider>);
    expect(await screen.findByText(/couldn't find that sponsor/)).toBeTruthy();
    cleanup();
    const api2 = makeApi("OWNER");
    api2.getSponsor.mockRejectedValueOnce(new Error("boom"));
    h.api = api2 as unknown as typeof h.api;
    render(<SessionProvider><SponsorDetailView /></SessionProvider>);
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't load this sponsor");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Acme SRL" })).toBeTruthy();
  });
});

describe("sponsor detail: editing and deleting", () => {
  it("edits the sponsor, normalizing empty fields to null, then reloads", async () => {
    const user = userEvent.setup();
    const api = await renderAs("ADMIN");
    await user.click(await screen.findByRole("button", { name: "Edit details" }));
    const name = screen.getByLabelText("Company name");
    await user.clear(name);
    await user.type(name, "Acme Group");
    await user.clear(screen.getByLabelText("Industry"));
    await user.selectOptions(screen.getByLabelText("Status"), "PAUSED");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(api.updateSponsor).toHaveBeenCalledWith(ORG_ID, "sp1", expect.objectContaining({ companyName: "Acme Group", industry: null, status: "PAUSED", website: "https://acme.example" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull());
    expect(api.getSponsor).toHaveBeenCalledTimes(2);
  });

  it("validates before saving and shows server errors", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.click(await screen.findByRole("button", { name: "Edit details" }));
    await user.clear(screen.getByLabelText("Company name"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Enter the company name.")).toBeTruthy();
    expect(api.updateSponsor).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Company name"), "Taken Name");
    api.updateSponsor.mockRejectedValueOnce(new ApiError(409, "duplicate_sponsor", "x"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already exists");
  });

  it("deletes only after confirmation, then returns to the list", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.click(await screen.findByRole("button", { name: "Delete Acme SRL" }));
    expect(api.deleteSponsor).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(api.deleteSponsor).toHaveBeenCalledWith(ORG_ID, "sp1");
    await waitFor(() => expect(h.router.push).toHaveBeenCalledWith("/dashboard/sponsors"));
  });

  it("explains why a sponsor with agreements cannot be deleted and stays on the page", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    api.deleteSponsor.mockRejectedValueOnce(new ApiError(409, "sponsor_has_agreements", "x"));
    await user.click(await screen.findByRole("button", { name: "Delete Acme SRL" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect((await screen.findByRole("alert")).textContent).toContain("has agreements");
    expect(h.router.push).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Acme SRL" })).toBeTruthy();
  });
});

describe("sponsor detail: contacts", () => {
  it("adds a contact", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.click(await screen.findByRole("button", { name: "Add contact" }));
    await user.type(screen.getByLabelText("Name"), "Ana Dinu");
    await user.type(screen.getByLabelText("Email"), "Ana@Acme.example");
    await user.click(screen.getByRole("button", { name: "Add contact", description: "" }).closest("form")!.querySelector("button[type=submit]") as HTMLElement);
    expect(api.addContact).toHaveBeenCalledWith(ORG_ID, "sp1", { name: "Ana Dinu", role: null, email: "ana@acme.example", phone: null, isPrimary: false });
    await waitFor(() => expect(api.getSponsor).toHaveBeenCalledTimes(2));
  });

  it("validates contact input", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.click(await screen.findByRole("button", { name: "Add contact" }));
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.click(document.querySelector("form button[type=submit]") as HTMLElement);
    expect(await screen.findByText("Enter the contact's name.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(api.addContact).not.toHaveBeenCalled();
  });

  it("makes another contact primary", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.click(await screen.findByRole("button", { name: "Make Ion Vasile the primary contact" }));
    expect(api.updateContact).toHaveBeenCalledWith(ORG_ID, "sp1", "c2", { isPrimary: true });
    expect(screen.queryByRole("button", { name: "Make Maria Pop the primary contact" })).toBeNull(); // already primary
  });

  it("edits a contact in place", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER", { sponsor: sponsorDetail({ contacts: [contact("c1", "Maria Pop", { isPrimary: true, phone: "+40 700 111 222" })] }) });
    await user.click(await screen.findByRole("button", { name: "Edit Maria Pop" }));
    const phone = screen.getByLabelText("Phone");
    await user.clear(phone);
    await user.click(screen.getByRole("button", { name: "Save contact" }));
    expect(api.updateContact).toHaveBeenCalledWith(ORG_ID, "sp1", "c1", { name: "Maria Pop", role: null, email: null, phone: null, isPrimary: true });
  });

  it("removes a contact only after confirmation", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    const row = (await screen.findByText("Ion Vasile")).closest("li") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Remove contact Ion Vasile" }));
    expect(api.deleteContact).not.toHaveBeenCalled();
    await user.click(within(row).getByRole("button", { name: "Yes, remove" }));
    expect(api.deleteContact).toHaveBeenCalledWith(ORG_ID, "sp1", "c2");
  });

  it("shows an empty state when there are no contacts", async () => {
    await renderAs("OWNER", { sponsor: sponsorDetail({ contacts: [] }) });
    expect(await screen.findByText(/No contacts yet/)).toBeTruthy();
  });
});
