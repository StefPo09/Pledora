import { describe, expect, it } from "vitest";
import { ApiError, createApiClient, describeApiError } from "@/lib/api";

function client(handler: (url: string, init: RequestInit) => Response | Promise<Response>, token: string | null = "tok") {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return handler(url, init);
  }) as unknown as typeof fetch;
  return { api: createApiClient({ baseUrl: "http://api.test", getToken: async () => token, fetchImpl }), calls };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("api client", () => {
  it("sends the bearer token and parses JSON", async () => {
    const { api, calls } = client(() => json({ id: "u1", email: "a@b.co", organizations: [] }));
    expect((await api.me()).email).toBe("a@b.co");
    expect(calls[0]!.url).toBe("http://api.test/v1/me");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });
  it("posts JSON bodies with a content type", async () => {
    const { api, calls } = client(() => json({ id: "o1", name: "Club", role: "OWNER" }, 201));
    await api.createOrganization("Club");
    expect(calls[0]!.init.method).toBe("POST");
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ name: "Club" });
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });
  it("URL-encodes path parameters", async () => {
    const { api, calls } = client(() => json({}));
    await api.getOrganization("a/b?c");
    expect(calls[0]!.url).toBe("http://api.test/v1/organizations/a%2Fb%3Fc");
  });
  it("does not call the network without a token", async () => {
    const { api, calls } = client(() => json({}), null);
    await expect(api.me()).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    expect(calls).toHaveLength(0);
  });
  it("maps API error bodies to ApiError with the server's code", async () => {
    const { api } = client(() => json({ error: "invalid_invitation", message: "internal detail" }, 404));
    const err = await api.acceptInvitation("t").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, code: "invalid_invitation" });
  });
  it("tolerates non-JSON error bodies and network failures", async () => {
    const html = client(() => new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(html.api.me()).rejects.toMatchObject({ status: 502, code: "request_error" });
    const down = createApiClient({ baseUrl: "http://x", getToken: async () => "t", fetchImpl: (async () => { throw new Error("boom"); }) as unknown as typeof fetch });
    await expect(down.me()).rejects.toMatchObject({ status: 0, code: "network_error" });
  });
  it("handles 204 responses", async () => {
    const { api } = client(() => new Response(null, { status: 204 }));
    await expect(api.acceptInvitation("t")).resolves.toBeUndefined();
  });
});

describe("api client: members, invitations, settings", () => {
  it("builds the right requests and encodes ids", async () => {
    const { api, calls } = client(() => json({}));
    await api.listMembers("o 1");
    await api.changeRole("o1", "u1", "ADMIN");
    await api.removeMember("o1", "u/1");
    await api.listInvitations("o1");
    await api.createInvitation("o1", { email: "a@b.co", role: "MEMBER" });
    await api.revokeInvitation("o1", "i1");
    await api.updateOrganization("o1", { website: null });
    const summary = calls.map((c) => `${c.init.method} ${c.url.replace("http://api.test", "")}`);
    expect(summary).toEqual([
      "GET /v1/organizations/o%201/members",
      "PATCH /v1/organizations/o1/members/u1",
      "DELETE /v1/organizations/o1/members/u%2F1",
      "GET /v1/organizations/o1/invitations",
      "POST /v1/organizations/o1/invitations",
      "DELETE /v1/organizations/o1/invitations/i1",
      "PATCH /v1/organizations/o1",
    ]);
    expect(JSON.parse(calls[1]!.init.body as string)).toEqual({ role: "ADMIN" });
    expect(JSON.parse(calls[4]!.init.body as string)).toEqual({ email: "a@b.co", role: "MEMBER" });
    expect(JSON.parse(calls[6]!.init.body as string)).toEqual({ website: null });
  });
});

describe("api client: sponsors", () => {
  it("builds list queries, skipping empty values, and encodes ids", async () => {
    const { api, calls } = client(() => json({ sponsors: [], total: 0, page: 1, pageSize: 25 }));
    await api.listSponsors("o1", { q: "ac me&x=1", status: "ACTIVE", sort: "updatedAt", order: "desc", page: 2 });
    await api.listSponsors("o1", { q: "" });
    await api.listSponsors("o1");
    expect(calls[0]!.url).toBe("http://api.test/v1/organizations/o1/sponsors?q=ac+me%26x%3D1&status=ACTIVE&sort=updatedAt&order=desc&page=2");
    expect(calls[1]!.url).toBe("http://api.test/v1/organizations/o1/sponsors");
    expect(calls[2]!.url).toBe("http://api.test/v1/organizations/o1/sponsors");
  });
  it("uses the right verbs and paths for sponsors and contacts", async () => {
    const { api, calls } = client(() => json({}));
    const input = { companyName: "A", status: "PROSPECT" as const, industry: null, website: null, email: null, phone: null, address: null, description: null, internalNotes: null };
    await api.createSponsor("o1", input);
    await api.getSponsor("o1", "s/1");
    await api.updateSponsor("o1", "s1", { industry: null });
    await api.deleteSponsor("o1", "s1");
    await api.sponsorActivity("o1", "s1");
    await api.addContact("o1", "s1", { name: "N", role: null, email: null, phone: null, isPrimary: false });
    await api.updateContact("o1", "s1", "c1", { isPrimary: true });
    await api.deleteContact("o1", "s1", "c1");
    expect(calls.map((c) => `${c.init.method} ${c.url.replace("http://api.test/v1/organizations/", "")}`)).toEqual([
      "POST o1/sponsors", "GET o1/sponsors/s%2F1", "PATCH o1/sponsors/s1", "DELETE o1/sponsors/s1", "GET o1/sponsors/s1/activity",
      "POST o1/sponsors/s1/contacts", "PATCH o1/sponsors/s1/contacts/c1", "DELETE o1/sponsors/s1/contacts/c1",
    ]);
  });
  it("explains sponsor-specific errors", () => {
    expect(describeApiError(new ApiError(409, "duplicate_sponsor", "x"))).toContain("already exists");
    expect(describeApiError(new ApiError(409, "sponsor_has_agreements", "x"))).toContain("agreements");
  });
});

describe("describeApiError", () => {
  it("returns friendly text and never leaks internals", () => {
    expect(describeApiError(new ApiError(409, "last_owner", "x"))).toContain("at least one owner");
    expect(describeApiError(new ApiError(429, "request_error", "x"))).toContain("Too many requests");
    expect(describeApiError(new ApiError(500, "internal_error", "stack trace here"))).toBe("Something went wrong. Please try again.");
    expect(describeApiError(new Error("secret db password"))).toBe("Something went wrong. Please try again.");
  });
});
