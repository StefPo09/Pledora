import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createTokenVerifier } from "../src/auth/verifier.js";
import type { Role } from "../src/lib/permissions.js";
import { makeDeps } from "./support/deps.js";
import { ISSUER, makeKeys, sign } from "./support/tokens.js";

let keys: Awaited<ReturnType<typeof makeKeys>>;
beforeAll(async () => {
  keys = await makeKeys();
});

interface Actor { id: string; email: string; token: string }

async function harness() {
  let current = new Date("2026-12-10T12:00:00Z");
  const made = makeDeps(createTokenVerifier({ issuer: ISSUER, key: keys.publicKey }), { now: () => current });
  const app: FastifyInstance = await buildApp({ FRONTEND_URL: "https://app.example.com", NODE_ENV: "test" }, made.deps);
  const actor = async (label: string, email?: string): Promise<Actor> => {
    const id = randomUUID();
    const mail = email ?? `${label}-${id.slice(0, 8)}@example.com`;
    return { id, email: mail, token: await sign({ sub: id, email: mail, key: keys.privateKey }) };
  };
  const call = (a: Actor | null, method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as object, headers: a ? { authorization: `Bearer ${a.token}` } : {} });
  const orgWith = async (owner: Actor, others: [Actor, Role][] = []) => {
    const orgId = (await call(owner, "POST", "/v1/organizations", { name: "Inv Club" })).json().id as string;
    for (const [u, role] of others) {
      await made.orgStore.upsertUser({ id: u.id, email: u.email });
      made.orgStore.members.push({ userId: u.id, orgId, role, createdAt: new Date() });
    }
    return orgId;
  };
  return { app, call, actor, orgWith, advanceDays: (d: number) => { current = new Date(current.getTime() + d * 86_400_000); }, ...made };
}

describe("creating invitations", () => {
  it("sends an email with the token only in the URL fragment, and never returns the token", async () => {
    const h = await harness();
    const owner = await h.actor("owner");
    const orgId = await h.orgWith(owner);
    const res = await h.call(owner, "POST", `/v1/organizations/${orgId}/invitations`, { email: "New@Example.com", role: "MEMBER" });
    expect(res.statusCode).toBe(201);
    expect(res.json().emailSent).toBe(true);
    const token = h.mailer.lastToken();
    expect(res.body).not.toContain(token);
    expect(h.mailer.sent[0]).toMatchObject({ to: "new@example.com" });
    expect(h.mailer.sent[0]!.text).toContain("https://app.example.com/invitations/accept#token=");
    // Stored as a hash only.
    expect(JSON.stringify(h.invitationStore.rows)).not.toContain(token);
    expect(res.json().invitation).toMatchObject({ email: "new@example.com", role: "MEMBER" });
  });

  it("is restricted to owners; non-members get 404", async () => {
    const h = await harness();
    const [owner, admin, member, outsider] = [await h.actor("o"), await h.actor("a"), await h.actor("m"), await h.actor("x")];
    const orgId = await h.orgWith(owner, [[admin, "ADMIN"], [member, "MEMBER"]]);
    const url = `/v1/organizations/${orgId}/invitations`;
    const body = { email: "p@example.com", role: "MEMBER" };
    expect((await h.call(member, "POST", url, body)).statusCode).toBe(403);
    expect((await h.call(admin, "POST", url, body)).statusCode).toBe(403);
    expect((await h.call(outsider, "POST", url, body)).statusCode).toBe(404);
    expect((await h.call(null, "POST", url, body)).statusCode).toBe(401);
    for (const who of [member, admin]) expect((await h.call(who, "GET", url)).statusCode).toBe(403);
    expect((await h.call(outsider, "GET", url)).statusCode).toBe(404);
    expect(h.mailer.sent).toHaveLength(0);
  });

  it("validates input and refuses to invite owners", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const url = `/v1/organizations/${await h.orgWith(owner)}/invitations`;
    for (const body of [{ email: "nope", role: "MEMBER" }, { email: "a@b.co", role: "OWNER" }, { email: "a@b.co" }, { role: "MEMBER" },
      { email: "a@b.co", role: "MEMBER", organizationId: randomUUID() }]) {
      expect((await h.call(owner, "POST", url, body)).statusCode, JSON.stringify(body)).toBe(400);
    }
  });

  it("rejects inviting an existing member (409)", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const url = `/v1/organizations/${await h.orgWith(owner)}/invitations`;
    const res = await h.call(owner, "POST", url, { email: owner.email.toUpperCase(), role: "ADMIN" });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("already_member");
  });

  it("enforces the plan's member limit counting pending invitations (402)", async () => {
    const h = await harness(); // Starter allows 3 members
    const owner = await h.actor("o");
    const orgId = await h.orgWith(owner);
    const url = `/v1/organizations/${orgId}/invitations`;
    expect((await h.call(owner, "POST", url, { email: "a@example.com", role: "MEMBER" })).statusCode).toBe(201);
    expect((await h.call(owner, "POST", url, { email: "b@example.com", role: "MEMBER" })).statusCode).toBe(201);
    const over = await h.call(owner, "POST", url, { email: "c@example.com", role: "MEMBER" });
    expect(over.statusCode).toBe(402);
    expect(over.json().error).toBe("plan_limit");
    // Re-inviting an already-invited email replaces it and is not blocked.
    expect((await h.call(owner, "POST", url, { email: "a@example.com", role: "ADMIN" })).statusCode).toBe(201);
    // A paid plan lifts the limit.
    h.orgStore.plans.set(orgId, { plan: "ORGANIZATION", status: "ACTIVE" });
    expect((await h.call(owner, "POST", url, { email: "c@example.com", role: "MEMBER" })).statusCode).toBe(201);
    // A lapsed subscription falls back to Starter limits.
    h.orgStore.plans.set(orgId, { plan: "ORGANIZATION", status: "CANCELED" });
    expect((await h.call(owner, "POST", url, { email: "d@example.com", role: "MEMBER" })).statusCode).toBe(402);
  });

  it("still creates the invitation but reports emailSent=false when email fails", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const orgId = await h.orgWith(owner);
    h.mailer.fail = true;
    const res = await h.call(owner, "POST", `/v1/organizations/${orgId}/invitations`, { email: "p@example.com", role: "MEMBER" });
    expect(res.statusCode).toBe(201);
    expect(res.json().emailSent).toBe(false);
    expect((await h.call(owner, "GET", `/v1/organizations/${orgId}/invitations`)).json().invitations).toHaveLength(1);
  });
});

describe("accepting invitations", () => {
  async function invited(role: "ADMIN" | "MEMBER" = "MEMBER") {
    const h = await harness();
    const owner = await h.actor("owner");
    const invitee = await h.actor("invitee", "Invitee@Example.com");
    const orgId = await h.orgWith(owner);
    await h.call(owner, "POST", `/v1/organizations/${orgId}/invitations`, { email: "invitee@example.com", role });
    return { h, owner, invitee, orgId, token: h.mailer.lastToken() };
  }

  it("adds the invitee with the invited role, and the token is single-use", async () => {
    const { h, invitee, orgId, token } = await invited("ADMIN");
    expect((await h.call(invitee, "GET", `/v1/organizations/${orgId}`)).statusCode).toBe(404); // not yet a member
    const res = await h.call(invitee, "POST", "/v1/invitations/accept", { token });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ organizationId: orgId, role: "ADMIN" });
    expect((await h.call(invitee, "GET", `/v1/organizations/${orgId}`)).json().role).toBe("ADMIN");
    const again = await h.call(invitee, "POST", "/v1/invitations/accept", { token });
    expect(again.statusCode).toBe(404);
    expect(again.json().error).toBe("invalid_invitation");
  });

  it("rejects a different signed-in user (403) without consuming the token", async () => {
    const { h, invitee, orgId, token } = await invited();
    const intruder = await h.actor("intruder");
    const res = await h.call(intruder, "POST", "/v1/invitations/accept", { token });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("invitation_email_mismatch");
    expect((await h.call(intruder, "GET", `/v1/organizations/${orgId}`)).statusCode).toBe(404);
    expect((await h.call(invitee, "POST", "/v1/invitations/accept", { token })).statusCode).toBe(200);
  });

  it("requires authentication and a well-formed token", async () => {
    const { h, invitee, token } = await invited();
    expect((await h.call(null, "POST", "/v1/invitations/accept", { token })).statusCode).toBe(401);
    for (const bad of [{}, { token: "short" }, { token: "x".repeat(300) }, { token: "has spaces in it, definitely not b64" }, { token, extra: 1 }]) {
      expect((await h.call(invitee, "POST", "/v1/invitations/accept", bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await h.call(invitee, "POST", "/v1/invitations/accept", { token: "A".repeat(43) })).statusCode).toBe(404);
  });

  it("rejects expired invitations", async () => {
    const { h, invitee, token } = await invited();
    h.advanceDays(8);
    expect((await h.call(invitee, "POST", "/v1/invitations/accept", { token })).statusCode).toBe(404);
  });

  it("a re-sent invitation invalidates the previous link", async () => {
    const { h, owner, invitee, orgId, token: oldToken } = await invited();
    await h.call(owner, "POST", `/v1/organizations/${orgId}/invitations`, { email: "invitee@example.com", role: "MEMBER" });
    const newToken = h.mailer.lastToken();
    expect(newToken).not.toBe(oldToken);
    expect((await h.call(invitee, "POST", "/v1/invitations/accept", { token: oldToken })).statusCode).toBe(404);
    expect((await h.call(invitee, "POST", "/v1/invitations/accept", { token: newToken })).statusCode).toBe(200);
  });
});

describe("listing and revoking", () => {
  it("lists only pending invitations, never token data, and revoke blocks acceptance", async () => {
    const h = await harness();
    const [owner, invitee] = [await h.actor("o"), await h.actor("i", "i@example.com")];
    const orgId = await h.orgWith(owner);
    const base = `/v1/organizations/${orgId}/invitations`;
    const created = (await h.call(owner, "POST", base, { email: "i@example.com", role: "MEMBER" })).json().invitation as { id: string };
    const token = h.mailer.lastToken();
    const list = await h.call(owner, "GET", base);
    expect(list.json().invitations).toHaveLength(1);
    expect(list.body).not.toContain(token);
    expect(list.body.toLowerCase()).not.toContain("tokenhash");
    expect((await h.call(owner, "DELETE", `${base}/${created.id}`)).statusCode).toBe(204);
    expect((await h.call(owner, "GET", base)).json().invitations).toHaveLength(0);
    expect((await h.call(invitee, "POST", "/v1/invitations/accept", { token })).statusCode).toBe(404);
    expect((await h.call(owner, "DELETE", `${base}/${created.id}`)).statusCode).toBe(404);
  });

  it("cannot revoke another organization's invitation", async () => {
    const h = await harness();
    const [ownerA, ownerB] = [await h.actor("a"), await h.actor("b")];
    const [orgA, orgB] = [await h.orgWith(ownerA), await h.orgWith(ownerB)];
    const inv = (await h.call(ownerA, "POST", `/v1/organizations/${orgA}/invitations`, { email: "p@example.com", role: "MEMBER" })).json().invitation as { id: string };
    // B is an owner of orgB, so passes the guard there, but the invitation belongs to orgA.
    expect((await h.call(ownerB, "DELETE", `/v1/organizations/${orgB}/invitations/${inv.id}`)).statusCode).toBe(404);
    // B has no access to orgA at all.
    expect((await h.call(ownerB, "DELETE", `/v1/organizations/${orgA}/invitations/${inv.id}`)).statusCode).toBe(404);
    expect((await h.call(ownerA, "GET", `/v1/organizations/${orgA}/invitations`)).json().invitations).toHaveLength(1);
  });
});
