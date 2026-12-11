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
  const made = makeDeps(createTokenVerifier({ issuer: ISSUER, key: keys.publicKey }));
  const app: FastifyInstance = await buildApp({ FRONTEND_URL: "http://localhost:3000", NODE_ENV: "test" }, made.deps);
  const actor = async (label: string): Promise<Actor> => {
    const id = randomUUID();
    const email = `${label}-${id.slice(0, 8)}@example.com`;
    return { id, email, token: await sign({ sub: id, email, key: keys.privateKey }) };
  };
  type M = "GET" | "POST" | "PATCH" | "DELETE";
  const call = (a: Actor | null, method: M, url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as object, headers: a ? { authorization: `Bearer ${a.token}` } : {} });
  const orgWith = async (owner: Actor, others: [Actor, Role][] = []) => {
    const orgId = (await call(owner, "POST", "/v1/organizations", { name: "Sponsor Club" })).json().id as string;
    for (const [u, role] of others) {
      await made.orgStore.upsertUser({ id: u.id, email: u.email });
      made.orgStore.members.push({ userId: u.id, orgId, role, createdAt: new Date() });
    }
    return orgId;
  };
  return { app, call, actor, orgWith, ...made };
}

describe("authorization", () => {
  it("owners and administrators can use the CRM; plain members cannot; outsiders get 404", async () => {
    const h = await harness();
    const [owner, admin, member, outsider] = [await h.actor("o"), await h.actor("a"), await h.actor("m"), await h.actor("x")];
    const orgId = await h.orgWith(owner, [[admin, "ADMIN"], [member, "MEMBER"]]);
    const base = `/v1/organizations/${orgId}/sponsors`;
    const made = (await h.call(owner, "POST", base, { companyName: "Acme" })).json() as { id: string };
    const sp = `${base}/${made.id}`;
    const probes: [string, string, unknown?][] = [
      ["GET", base], ["POST", base, { companyName: "X" }], ["GET", sp], ["PATCH", sp, { industry: "x" }], ["DELETE", `${base}/${randomUUID()}`],
      ["GET", `${sp}/activity`], ["POST", `${sp}/contacts`, { name: "P" }], ["PATCH", `${sp}/contacts/${randomUUID()}`, { name: "P" }],
      ["DELETE", `${sp}/contacts/${randomUUID()}`],
    ];
    for (const [m, u, body] of probes) {
      const label = `${m} ${u.replace(orgId, ":org").replace(made.id, ":s")}`;
      expect((await h.call(null, m as "GET", u, body)).statusCode, `${label} unauthenticated`).toBe(401);
      expect((await h.call(member, m as "GET", u, body)).statusCode, `${label} member`).toBe(403);
      expect((await h.call(outsider, m as "GET", u, body)).statusCode, `${label} outsider`).toBe(404);
    }
    expect((await h.call(admin, "GET", base)).statusCode).toBe(200);
    expect((await h.call(admin, "POST", base, { companyName: "By Admin" })).statusCode).toBe(201);
  });

  it("never exposes one organization's sponsors to another", async () => {
    const h = await harness();
    const [ownerA, ownerB] = [await h.actor("a"), await h.actor("b")];
    const [orgA, orgB] = [await h.orgWith(ownerA), await h.orgWith(ownerB)];
    const s = (await h.call(ownerA, "POST", `/v1/organizations/${orgA}/sponsors`, { companyName: "A-only", internalNotes: "secret" })).json() as { id: string };
    // B is a legitimate owner of orgB, so passes the membership guard there, but the id belongs to orgA.
    for (const [m, suffix, body] of [["GET", "", undefined], ["PATCH", "", { industry: "x" }], ["DELETE", "", undefined], ["GET", "/activity", undefined], ["POST", "/contacts", { name: "x" }]] as const) {
      const res = await h.call(ownerB, m, `/v1/organizations/${orgB}/sponsors/${s.id}${suffix}`, body);
      expect(res.statusCode, `${m}${suffix}`).toBe(404);
      expect(res.body).not.toContain("secret");
    }
    expect((await h.call(ownerB, "GET", `/v1/organizations/${orgB}/sponsors`)).json().total).toBe(0);
    expect((await h.call(ownerB, "GET", `/v1/organizations/${orgA}/sponsors/${s.id}`)).statusCode).toBe(404);
  });
});

describe("creating and editing", () => {
  it("applies defaults, normalizes input and clears optional fields", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const base = `/v1/organizations/${await h.orgWith(owner)}/sponsors`;
    const res = await h.call(owner, "POST", base, { companyName: "  Acme SRL  ", email: " Info@Acme.EXAMPLE ", website: "", industry: "  Retail " });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ companyName: "Acme SRL", email: "info@acme.example", website: null, industry: "Retail", status: "PROSPECT", description: null, contacts: [] });
    const id = res.json().id as string;
    const patched = await h.call(owner, "PATCH", `${base}/${id}`, { industry: "", status: "ACTIVE", website: "https://acme.example" });
    expect(patched.json()).toMatchObject({ industry: null, status: "ACTIVE", website: "https://acme.example" });
  });

  it("rejects invalid, unknown and unsafe input", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const base = `/v1/organizations/${await h.orgWith(owner)}/sponsors`;
    const bad: unknown[] = [
      {}, { companyName: "" }, { companyName: "   " }, { companyName: "x".repeat(121) },
      { companyName: "A", website: "javascript:alert(1)" }, { companyName: "A", website: "ftp://x.example" }, { companyName: "A", website: "not a url" },
      { companyName: "A", email: "nope" }, { companyName: "A", phone: "call me maybe" }, { companyName: "A", status: "VIP" },
      { companyName: "A", internalNotes: "x".repeat(5001) }, { companyName: "A", organizationId: randomUUID() }, { companyName: "A", id: randomUUID() },
    ];
    for (const body of bad) expect((await h.call(owner, "POST", base, body)).statusCode, JSON.stringify(body).slice(0, 60)).toBe(400);
    const id = (await h.call(owner, "POST", base, { companyName: "Ok" })).json().id as string;
    for (const body of [{}, { organizationId: randomUUID() }, { companyName: "" }, { status: "x" }]) {
      expect((await h.call(owner, "PATCH", `${base}/${id}`, body)).statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await h.call(owner, "GET", `${base}/not-a-uuid`)).statusCode).toBe(400);
  });

  it("reports duplicate names with 409", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const base = `/v1/organizations/${await h.orgWith(owner)}/sponsors`;
    await h.call(owner, "POST", base, { companyName: "Acme" });
    const dup = await h.call(owner, "POST", base, { companyName: "ACME" });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error).toBe("duplicate_sponsor");
  });

  it("enforces the plan's sponsor limit (Starter: 5)", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const orgId = await h.orgWith(owner);
    const base = `/v1/organizations/${orgId}/sponsors`;
    for (let i = 1; i <= 5; i++) expect((await h.call(owner, "POST", base, { companyName: `S${i}` })).statusCode).toBe(201);
    const over = await h.call(owner, "POST", base, { companyName: "S6" });
    expect(over.statusCode).toBe(402);
    expect(over.json().error).toBe("plan_limit");
    h.orgStore.plans.set(orgId, { plan: "ORGANIZATION", status: "ACTIVE" });
    expect((await h.call(owner, "POST", base, { companyName: "S6" })).statusCode).toBe(201);
  });

  it("deletes a sponsor, and refuses when it has agreements", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const base = `/v1/organizations/${await h.orgWith(owner)}/sponsors`;
    const a = (await h.call(owner, "POST", base, { companyName: "Deletable" })).json().id as string;
    const b = (await h.call(owner, "POST", base, { companyName: "Contracted" })).json().id as string;
    h.sponsorStore.withAgreements.add(b);
    expect((await h.call(owner, "DELETE", `${base}/${a}`)).statusCode).toBe(204);
    expect((await h.call(owner, "GET", `${base}/${a}`)).statusCode).toBe(404);
    const blocked = await h.call(owner, "DELETE", `${base}/${b}`);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error).toBe("sponsor_has_agreements");
  });
});

describe("listing", () => {
  it("supports search, status filter, sorting and pagination, and validates the query", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const orgId = await h.orgWith(owner);
    h.orgStore.plans.set(orgId, { plan: "PROFESSIONAL", status: "ACTIVE" });
    const base = `/v1/organizations/${orgId}/sponsors`;
    for (const [n, s] of [["Alpha", "ACTIVE"], ["Bravo", "PROSPECT"], ["Charlie", "ACTIVE"]] as const) await h.call(owner, "POST", base, { companyName: n, status: s });
    const names = (r: { json: () => { sponsors: { companyName: string }[] } }) => r.json().sponsors.map((s) => s.companyName);
    expect(names(await h.call(owner, "GET", `${base}?status=ACTIVE&order=desc`))).toEqual(["Charlie", "Alpha"]);
    expect(names(await h.call(owner, "GET", `${base}?q=brav`))).toEqual(["Bravo"]);
    expect(names(await h.call(owner, "GET", `${base}?q=%20%20`))).toEqual(["Alpha", "Bravo", "Charlie"]); // blank search ignored
    const page = (await h.call(owner, "GET", `${base}?pageSize=2&page=2`)).json();
    expect(page).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page.sponsors.map((s: { companyName: string }) => s.companyName)).toEqual(["Charlie"]);
    for (const qs of ["pageSize=1000", "pageSize=0", "page=0", "page=abc", "sort=password", "order=sideways", "status=VIP", `q=${"x".repeat(101)}`]) {
      expect((await h.call(owner, "GET", `${base}?${qs}`)).statusCode, qs).toBe(400);
    }
  });
});

describe("contacts and activity", () => {
  it("manages contacts, keeps one primary, and records activity without personal data", async () => {
    const h = await harness();
    const owner = await h.actor("o");
    const base = `/v1/organizations/${await h.orgWith(owner)}/sponsors`;
    const sid = (await h.call(owner, "POST", base, { companyName: "Acme" })).json().id as string;
    const first = await h.call(owner, "POST", `${base}/${sid}/contacts`, { name: " Maria Pop ", email: "Maria@Acme.example", phone: "+40 700 000 000", role: "CMO" });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ name: "Maria Pop", email: "maria@acme.example", isPrimary: true });
    const second = (await h.call(owner, "POST", `${base}/${sid}/contacts`, { name: "Ion Vasile", isPrimary: true })).json() as { id: string };
    const detail = (await h.call(owner, "GET", `${base}/${sid}`)).json();
    expect(detail.contacts.map((c: { name: string; isPrimary: boolean }) => [c.name, c.isPrimary])).toEqual([["Ion Vasile", true], ["Maria Pop", false]]);
    expect((await h.call(owner, "PATCH", `${base}/${sid}/contacts/${second.id}`, { role: "" })).json().role).toBeNull();
    expect((await h.call(owner, "DELETE", `${base}/${sid}/contacts/${second.id}`)).statusCode).toBe(204);
    expect((await h.call(owner, "DELETE", `${base}/${sid}/contacts/${second.id}`)).statusCode).toBe(404);
    for (const body of [{}, { name: "" }, { name: "A", email: "bad" }, { name: "A", phone: "abc" }, { name: "A", extra: 1 }]) {
      expect((await h.call(owner, "POST", `${base}/${sid}/contacts`, body)).statusCode, JSON.stringify(body)).toBe(400);
    }
    const activity = (await h.call(owner, "GET", `${base}/${sid}/activity`)).json().activity as { action: string; actorEmail: string }[];
    expect(activity.map((a) => a.action)).toEqual(["sponsor.contact_removed", "sponsor.contact_updated", "sponsor.contact_added", "sponsor.contact_added", "sponsor.created"]);
    expect(activity[0]!.actorEmail).toBe(owner.email);
    expect(JSON.stringify(activity)).not.toContain("Maria");
  });
});
