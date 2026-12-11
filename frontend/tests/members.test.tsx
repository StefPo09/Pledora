// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { invitation, makeApi, me, ORG_ID } from "./helpers/fixtures";

const h = vi.hoisted(() => ({ api: {} as Record<string, ReturnType<typeof vi.fn>>, router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({ getApi: () => h.api }));
vi.mock("next/navigation", () => ({ useRouter: () => h.router, usePathname: () => "/dashboard/members" }));
vi.mock("@/lib/supabase/browser", () => ({ getBrowserSupabase: () => ({ auth: { signOut: vi.fn(async () => ({})) } }) }));

import { MembersView } from "@/components/dashboard/members-view";
import { SessionProvider } from "@/components/dashboard/session-provider";

type Role = "OWNER" | "ADMIN" | "MEMBER";
async function renderAs(role: Role, opts: Parameters<typeof makeApi>[1] = {}) {
  const api = makeApi(role, opts);
  h.api = api as unknown as typeof h.api;
  render(<SessionProvider><MembersView /></SessionProvider>);
  await screen.findByRole("heading", { name: "Members" });
  return api;
}

beforeEach(() => {
  localStorage.clear();
  h.router.replace.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("members screen: what each role sees", () => {
  it("owner gets role selects, remove, invite form and pending invitations", async () => {
    const api = await renderAs("OWNER", { invitations: [invitation("i1", "pending@example.com", "ADMIN")] });
    expect(await screen.findByRole("heading", { name: "3 members" })).toBeTruthy();
    expect(screen.getByLabelText("Role for ana@example.com")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove ana@example.com" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Leave this organization" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Invite someone" })).toBeTruthy();
    expect(await screen.findByText("pending@example.com")).toBeTruthy();
    expect(api.listInvitations).toHaveBeenCalledWith(ORG_ID);
  });

  it("a plain member sees a read-only list and never requests invitations", async () => {
    const api = await renderAs("MEMBER");
    await screen.findByRole("heading", { name: "3 members" });
    expect(screen.queryByLabelText("Role for ana@example.com")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Invite someone" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Pending invitations" })).toBeNull();
    expect(screen.getByText("Administrator")).toBeTruthy(); // Bob's role as text
    expect(screen.getByRole("button", { name: "Leave this organization" })).toBeTruthy();
    expect(api.listInvitations).not.toHaveBeenCalled();
  });

  it("an administrator is read-only too (only owners manage members)", async () => {
    await renderAs("ADMIN");
    await screen.findByRole("heading", { name: "3 members" });
    expect(screen.queryByLabelText("Role for bob@example.com")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Invite someone" })).toBeNull();
  });

  it("shows the member's name with their email beneath, and marks the current user", async () => {
    await renderAs("OWNER");
    await screen.findByText("Ana Pop");
    expect(screen.getByText("ana@example.com")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();
  });
});

describe("changing roles and removing members", () => {
  it("changes a role through the API and shows the result", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    const select = (await screen.findByLabelText("Role for ana@example.com")) as HTMLSelectElement;
    await user.selectOptions(select, "ADMIN");
    expect(api.changeRole).toHaveBeenCalledWith(ORG_ID, "u2", "ADMIN");
    await waitFor(() => expect((screen.getByLabelText("Role for ana@example.com") as HTMLSelectElement).value).toBe("ADMIN"));
  });

  it("explains the last-owner rule and leaves the role unchanged", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    api.changeRole.mockRejectedValueOnce(new ApiError(409, "last_owner", "x"));
    const select = (await screen.findByLabelText("Role for me@example.com")) as HTMLSelectElement;
    await user.selectOptions(select, "MEMBER");
    expect((await screen.findByRole("alert")).textContent).toContain("at least one owner");
    expect((screen.getByLabelText("Role for me@example.com") as HTMLSelectElement).value).toBe("OWNER");
  });

  it("removal needs a second confirmation and Cancel does nothing", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.click(await screen.findByRole("button", { name: "Remove ana@example.com" }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Remove ana@example.com" }));
    await user.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect(api.removeMember).toHaveBeenCalledWith(ORG_ID, "u2");
    await waitFor(() => expect(screen.queryByText("Ana Pop")).toBeNull());
    expect(screen.getByRole("heading", { name: "2 members" })).toBeTruthy();
  });

  it("surfaces a server refusal instead of silently failing", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    api.removeMember.mockRejectedValueOnce(new ApiError(403, "forbidden", "x"));
    await user.click(await screen.findByRole("button", { name: "Remove bob@example.com" }));
    await user.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect((await screen.findByRole("alert")).textContent).toContain("permission");
    expect(screen.getByText("bob@example.com")).toBeTruthy();
  });

  it("leaving removes yourself, reloads your organizations and goes to the dashboard", async () => {
    const user = userEvent.setup();
    const api = await renderAs("MEMBER");
    api.me.mockResolvedValue(me("MEMBER", []));
    await user.click(await screen.findByRole("button", { name: "Leave this organization" }));
    await user.click(screen.getByRole("button", { name: "Yes, leave" }));
    expect(api.removeMember).toHaveBeenCalledWith(ORG_ID, "me");
    await waitFor(() => expect(h.router.replace).toHaveBeenCalledWith("/dashboard"));
    expect(api.me).toHaveBeenCalledTimes(2);
  });
});

describe("inviting", () => {
  it("validates before calling the API", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.type(await screen.findByLabelText("Email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText("Enter a valid email address.")).toBeTruthy();
    expect(api.createInvitation).not.toHaveBeenCalled();
  });

  it("sends a normalized invitation, lists it and clears the form", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    const email = (await screen.findByLabelText("Email")) as HTMLInputElement;
    await user.type(email, "  New.Person@Example.com ");
    await user.selectOptions(screen.getByLabelText("Role"), "ADMIN");
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(api.createInvitation).toHaveBeenCalledWith(ORG_ID, { email: "new.person@example.com", role: "ADMIN" });
    expect(await screen.findByText("Invitation sent to new.person@example.com.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Pending invitations" }).parentElement?.textContent).toContain("new.person@example.com");
    expect(email.value).toBe("");
  });

  it("tells the owner when the email could not be sent", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    api.createInvitation.mockResolvedValueOnce({ invitation: invitation("i9", "x@example.com"), emailSent: false });
    await user.type(await screen.findByLabelText("Email"), "x@example.com");
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect((await screen.findByRole("status")).textContent).toContain("could not be sent");
  });

  it("shows plan-limit and already-member errors in plain language", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER");
    await user.type(await screen.findByLabelText("Email"), "a@example.com");
    api.createInvitation.mockRejectedValueOnce(new ApiError(402, "plan_limit", "x"));
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect((await screen.findByRole("alert")).textContent).toContain("limit has been reached");
    api.createInvitation.mockRejectedValueOnce(new ApiError(409, "already_member", "x"));
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("already a member"));
  });

  it("resends a pending invitation with its original email and role", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER", { invitations: [invitation("i1", "pending@example.com", "ADMIN")] });
    await user.click(await screen.findByRole("button", { name: "Resend invitation to pending@example.com" }));
    expect(api.createInvitation).toHaveBeenCalledWith(ORG_ID, { email: "pending@example.com", role: "ADMIN" });
  });

  it("revokes a pending invitation only after confirmation", async () => {
    const user = userEvent.setup();
    const api = await renderAs("OWNER", { invitations: [invitation("i1", "pending@example.com")] });
    await user.click(await screen.findByRole("button", { name: "Revoke invitation for pending@example.com" }));
    expect(api.revokeInvitation).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, revoke" }));
    expect(api.revokeInvitation).toHaveBeenCalledWith(ORG_ID, "i1");
    await waitFor(() => expect(screen.getByText("No pending invitations.")).toBeTruthy());
  });
});

describe("loading problems", () => {
  it("shows an error with a working retry when members cannot be loaded", async () => {
    const user = userEvent.setup();
    const api = makeApi("OWNER");
    h.api = api as unknown as typeof h.api;
    api.listMembers.mockRejectedValueOnce(new Error("network"));
    render(<SessionProvider><MembersView /></SessionProvider>);
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't load the members");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "3 members" })).toBeTruthy();
  });

  it("asks you to create an organization when you have none", async () => {
    const api = makeApi("OWNER", { orgs: [] });
    h.api = api as unknown as typeof h.api;
    render(<SessionProvider><MembersView /></SessionProvider>);
    expect(await screen.findByText(/Create an organization first/)).toBeTruthy();
    expect(api.listMembers).not.toHaveBeenCalled();
  });
});
