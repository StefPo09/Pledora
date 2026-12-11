import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createTokenVerifier } from "../src/auth/verifier.js";
import type { Role } from "../src/lib/permissions.js";
import { ISSUER, makeKeys, sign } from "./support/tokens.js";
import { makeDeps } from "./support/deps.js";
import type { MemoryOrgStore } from "./support/memory-store.js";

let app: FastifyInstance;
let store: MemoryOrgStore;
let keys: Awaited<ReturnType<typeof makeKeys>>;

beforeAll(async () => {
  keys = await makeKeys();
  const made = makeDeps(createTokenVerifier({ issuer: ISSUER, key: keys.publicKey }));
  store = made.orgStore;
  app = await buildApp({ FRONTEND_URL: "http://localhost:3000", NODE_ENV: "test" }, made.deps);
});
afterAll(async () => {
  await app.close();
});

interface Actor { id: string; email: string; token: string }
async function actor(label: string): Promise<Actor> {
  const id = randomUUID();
  const email = `${label}-${id.slice(0, 8)}@example.com`;
  return { id, email, token: await sign({ sub: id, email, key: keys.privateKey }) };
}
const call = (a: Actor | null, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method, url, payload: payload as object, headers: { ...(a ? { authorization: `Bearer ${a.token}` } : {}), ...headers } });

/** Creates an org owned by `owner` through the API, then seeds extra members directly (no invite API yet). */
async function orgWith(owner: Actor, others: [Actor, Role][] = []) {
  const res = await call(owner, "POST", "/v1/organizations", { name: "Test Club" });
  const orgId = res.json().id as string;
  for (const [u, role] of others) {
    await store.upsertUser({ id: u.id, email: u.email });
    store.members.push({ userId: u.id, orgId, role, createdAt: new Date() });
  }
  return orgId;
}

describe("authentication", () => {
  it("rejects missing, malformed and invalid tokens with 401", async () => {
    const u = await actor("a");
    expect((await call(null, "GET", "/v1/me")).statusCode).toBe(401);
    expect((await call(null, "GET", "/v1/me", undefined, { authorization: "Token abc" })).statusCode).toBe(401);
    expect((await call(null, "GET", "/v1/me", undefined, { authorization: "Bearer nope" })).statusCode).toBe(401);
    const expired = await sign({ sub: u.id, key: keys.privateKey, expiresIn: -10 });
    expect((await call(null, "GET", "/v1/organizations", undefined, { authorization: `Bearer ${expired}` })).statusCode).toBe(401);
  });
  it("does not leak why a token failed", async () => {
    const res = await call(null, "GET", "/v1/me", undefined, { authorization: "Bearer nope" });
    expect(res.json()).toEqual({ error: "unauthorized" });
  });
  it("protects every organization route", async () => {
    const id = randomUUID();
    for (const [m, u] of [["GET", "/v1/organizations"], ["POST", "/v1/organizations"], ["GET", `/v1/organizations/${id}`],
      ["PATCH", `/v1/organizations/${id}`], ["GET", `/v1/organizations/${id}/members`],
      ["PATCH", `/v1/organizations/${id}/members/${id}`], ["DELETE", `/v1/organizations/${id}/members/${id}`]] as const) {
      expect((await call(null, m, u, m === "GET" || m === "DELETE" ? undefined : {})).statusCode, `${m} ${u}`).toBe(401);
    }
  });
});

describe("/v1/me and organization creation", () => {
  it("syncs the user and lists their organizations", async () => {
    const a = await actor("me");
    const res = await call(a, "GET", "/v1/me");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: a.id, email: a.email, organizations: [] });
    await call(a, "POST", "/v1/organizations", { name: "Club Alpha" });
    expect((await call(a, "GET", "/v1/me")).json().organizations).toHaveLength(1);
  });
  it("creates an organization owned by the caller", async () => {
    const a = await actor("own");
    const res = await call(a, "POST", "/v1/organizations", { name: "  Club Beta  " });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ name: "Club Beta", role: "OWNER" });
    expect(store.activity.some((l) => l.action === "organization.created" && l.actorId === a.id)).toBe(true);
  });
  it("validates input", async () => {
    const a = await actor("val");
    expect((await call(a, "POST", "/v1/organizations", { name: "x" })).statusCode).toBe(400);
    expect((await call(a, "POST", "/v1/organizations", {})).statusCode).toBe(400);
    expect((await call(a, "POST", "/v1/organizations", { name: "Fine Name", role: "OWNER", ownerId: randomUUID() })).statusCode).toBe(400);
    const bad = await app.inject({ method: "POST", url: "/v1/organizations", payload: "{oops", headers: { authorization: `Bearer ${a.token}`, "content-type": "application/json" } });
    expect(bad.statusCode).toBe(400);
  });
});

describe("tenant isolation", () => {
  it("returns 404 (not 403) for every route when the caller is not a member", async () => {
    const [owner, outsider] = [await actor("owner"), await actor("outsider")];
    const orgId = await orgWith(owner, [[await actor("m"), "MEMBER"]]);
    const base = `/v1/organizations/${orgId}`;
    const victim = store.members.find((m) => m.orgId === orgId && m.role === "MEMBER")!.userId;
    for (const [m, u, body] of [
      ["GET", base, undefined], ["PATCH", base, { name: "Hijacked" }], ["GET", `${base}/members`, undefined],
      ["PATCH", `${base}/members/${victim}`, { role: "OWNER" }], ["DELETE", `${base}/members/${victim}`, undefined],
    ] as const) {
      const res = await call(outsider, m, u, body);
      expect(res.statusCode, `${m} ${u}`).toBe(404);
      expect(res.json()).toEqual({ error: "not_found" });
    }
    // Nothing changed.
    expect(store.orgs.get(orgId)!.name).toBe("Test Club");
    expect(store.members.find((m) => m.userId === victim)!.role).toBe("MEMBER");
  });
  it("an unknown org and an org you are not in look identical", async () => {
    const outsider = await actor("o2");
    const owner = await actor("o3");
    const real = await orgWith(owner);
    const a = await call(outsider, "GET", `/v1/organizations/${real}`);
    const b = await call(outsider, "GET", `/v1/organizations/${randomUUID()}`);
    expect([a.statusCode, a.json()]).toEqual([b.statusCode, b.json()]);
  });
  it("only lists the caller's own organizations", async () => {
    const [a, b] = [await actor("la"), await actor("lb")];
    await orgWith(a);
    const orgB = await orgWith(b);
    const mine = (await call(b, "GET", "/v1/organizations")).json().organizations;
    expect(mine.map((o: { id: string }) => o.id)).toEqual([orgB]);
  });
  it("rejects non-UUID ids with 400", async () => {
    const a = await actor("bad");
    expect((await call(a, "GET", "/v1/organizations/not-a-uuid")).statusCode).toBe(400);
  });
});

describe("roles and permissions", () => {
  it("lets any member read the org and member list", async () => {
    const [o, m] = [await actor("o"), await actor("m")];
    const orgId = await orgWith(o, [[m, "MEMBER"]]);
    expect((await call(m, "GET", `/v1/organizations/${orgId}`)).json().role).toBe("MEMBER");
    expect((await call(m, "GET", `/v1/organizations/${orgId}/members`)).json().members).toHaveLength(2);
  });
  it("only owners can edit the organization", async () => {
    const [o, ad, m] = [await actor("o"), await actor("ad"), await actor("m")];
    const orgId = await orgWith(o, [[ad, "ADMIN"], [m, "MEMBER"]]);
    const url = `/v1/organizations/${orgId}`;
    expect((await call(m, "PATCH", url, { name: "Nope" })).statusCode).toBe(403);
    expect((await call(ad, "PATCH", url, { name: "Nope" })).statusCode).toBe(403);
    const ok = await call(o, "PATCH", url, { name: "Renamed", website: "https://club.example", description: null });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ name: "Renamed", website: "https://club.example" });
  });
  it("rejects unsafe website URLs and empty updates", async () => {
    const o = await actor("o");
    const url = `/v1/organizations/${await orgWith(o)}`;
    expect((await call(o, "PATCH", url, { website: "javascript:alert(1)" })).statusCode).toBe(400);
    expect((await call(o, "PATCH", url, {})).statusCode).toBe(400);
    expect((await call(o, "PATCH", url, { slug: "takeover" })).statusCode).toBe(400);
  });
  it("only owners can change roles; admins and members cannot", async () => {
    const [o, ad, m] = [await actor("o"), await actor("ad"), await actor("m")];
    const orgId = await orgWith(o, [[ad, "ADMIN"], [m, "MEMBER"]]);
    const url = (u: Actor) => `/v1/organizations/${orgId}/members/${u.id}`;
    expect((await call(m, "PATCH", url(m), { role: "OWNER" })).statusCode).toBe(403); // self-escalation
    expect((await call(ad, "PATCH", url(m), { role: "ADMIN" })).statusCode).toBe(403);
    const ok = await call(o, "PATCH", url(m), { role: "ADMIN" });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().role).toBe("ADMIN");
    expect((await call(o, "PATCH", url(m), { role: "SUPERUSER" })).statusCode).toBe(400);
  });
  it("ignores role claims supplied by the client", async () => {
    const [o, m] = [await actor("o"), await actor("m")];
    const orgId = await orgWith(o, [[m, "MEMBER"]]);
    const res = await call(m, "PATCH", `/v1/organizations/${orgId}`, { name: "x1" }, { "x-role": "OWNER", "x-organization-role": "OWNER" });
    expect(res.statusCode).toBe(403);
  });
  it("only owners can remove others; anyone can leave", async () => {
    const [o, ad, m] = [await actor("o"), await actor("ad"), await actor("m")];
    const orgId = await orgWith(o, [[ad, "ADMIN"], [m, "MEMBER"]]);
    const url = (u: Actor) => `/v1/organizations/${orgId}/members/${u.id}`;
    expect((await call(m, "DELETE", url(ad))).statusCode).toBe(403);
    expect((await call(ad, "DELETE", url(o))).statusCode).toBe(403);
    expect((await call(m, "DELETE", url(m))).statusCode).toBe(204); // leave
    expect((await call(m, "GET", `/v1/organizations/${orgId}`)).statusCode).toBe(404); // access gone
    expect((await call(o, "DELETE", url(ad))).statusCode).toBe(204);
    expect(store.activity.filter((l) => l.action === "member.removed")).toHaveLength(2);
  });
  it("never leaves an organization without an owner", async () => {
    const [o, m] = [await actor("o"), await actor("m")];
    const orgId = await orgWith(o, [[m, "MEMBER"]]);
    const self = `/v1/organizations/${orgId}/members/${o.id}`;
    const demote = await call(o, "PATCH", self, { role: "MEMBER" });
    expect(demote.statusCode).toBe(409);
    expect(demote.json().error).toBe("last_owner");
    expect((await call(o, "DELETE", self)).statusCode).toBe(409);
    await call(o, "PATCH", `/v1/organizations/${orgId}/members/${m.id}`, { role: "OWNER" });
    expect((await call(o, "DELETE", self)).statusCode).toBe(204);
  });
  it("returns 404 when the target is not a member of this organization", async () => {
    const [o, stranger] = [await actor("o"), await actor("s")];
    const orgId = await orgWith(o);
    expect((await call(o, "PATCH", `/v1/organizations/${orgId}/members/${stranger.id}`, { role: "ADMIN" })).statusCode).toBe(404);
  });
});

describe("rate limiting", () => {
  it("throttles organization creation per client", async () => {
    const limited = await buildApp(
      { FRONTEND_URL: "http://localhost:3000", NODE_ENV: "test" },
      makeDeps(createTokenVerifier({ issuer: ISSUER, key: keys.publicKey })).deps,
      { createOrgPerMinute: 3 },
    );
    const a = await actor("rl");
    const post = () => limited.inject({ method: "POST", url: "/v1/organizations", payload: { name: "Spam Org" }, headers: { authorization: `Bearer ${a.token}` } });
    const codes = [(await post()).statusCode, (await post()).statusCode, (await post()).statusCode, (await post()).statusCode];
    expect(codes).toEqual([201, 201, 201, 429]);
    await limited.close();
  });
});
