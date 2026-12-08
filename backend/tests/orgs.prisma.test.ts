import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LastOwnerError } from "../src/errors.js";
import { createPrismaClient, PrismaOrgStore } from "../src/orgs/prisma-store.js";
import { newUser, runStoreContract } from "./support/store-contract.js";

// Integration tests against a REAL Postgres. Skipped unless TEST_DATABASE_URL is set, e.g.
//   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/pledora_test npm test
// WARNING: the schema in that database is dropped and recreated.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("PrismaOrgStore (real Postgres)", () => {
  const db = createPrismaClient(url ?? "postgresql://unused");
  const store = new PrismaOrgStore(db);
  Object.assign(store, {
    __seedMember: async (organizationId: string, userId: string) => {
      await db.membership.create({ data: { organizationId, userId, role: "MEMBER" } });
    },
  });

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query(readFileSync(new URL("./support/schema.sql", import.meta.url), "utf8"));
    await client.end();
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  runStoreContract("prisma", async () => store);

  it("creates the Starter subscription and audit entry in the same transaction", async () => {
    const owner = await newUser(store);
    const org = await store.createOrganization({ name: "Audit Me", ownerId: owner });
    const sub = await db.subscription.findUnique({ where: { organizationId: org.id } });
    expect(sub).toMatchObject({ plan: "STARTER", status: "ACTIVE" });
    const logs = await db.activityLog.findMany({ where: { organizationId: org.id } });
    expect(logs.map((l) => [l.action, l.actorId])).toEqual([["organization.created", owner]]);
  });

  it("records role changes and removals in the audit log", async () => {
    const [a, b] = [await newUser(store), await newUser(store)];
    const org = await store.createOrganization({ name: "Logs", ownerId: a });
    await db.membership.create({ data: { organizationId: org.id, userId: b, role: "MEMBER" } });
    await store.changeRole(org.id, a, b, "ADMIN");
    await store.removeMember(org.id, a, b);
    const actions = (await db.activityLog.findMany({ where: { organizationId: org.id }, orderBy: { createdAt: "asc" } })).map((l) => l.action);
    expect(actions).toEqual(["organization.created", "member.role_changed", "member.removed"]);
  });

  it("rolls back organization creation when the owner does not exist", async () => {
    await expect(store.createOrganization({ name: "Ghost", ownerId: randomUUID() })).rejects.toThrow();
    expect(await db.organization.count({ where: { name: "Ghost" } })).toBe(0);
  });

  it("two owners demoting each other concurrently can never leave zero owners", async () => {
    for (let i = 0; i < 10; i++) {
      const [a, b] = [await newUser(store), await newUser(store)];
      const org = await store.createOrganization({ name: `Race ${i}`, ownerId: a });
      await db.membership.create({ data: { organizationId: org.id, userId: b, role: "OWNER" } });
      const results = await Promise.allSettled([
        store.changeRole(org.id, a, a, "MEMBER"),
        store.changeRole(org.id, b, b, "MEMBER"),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const rejected = results.find((r) => r.status === "rejected");
      expect(rejected && "reason" in rejected && rejected.reason).toBeInstanceOf(LastOwnerError);
      expect(await db.membership.count({ where: { organizationId: org.id, role: "OWNER" } })).toBe(1);
    }
  });

  it("two owners removing each other concurrently can never leave zero owners", async () => {
    for (let i = 0; i < 10; i++) {
      const [a, b] = [await newUser(store), await newUser(store)];
      const org = await store.createOrganization({ name: `RaceRm ${i}`, ownerId: a });
      await db.membership.create({ data: { organizationId: org.id, userId: b, role: "OWNER" } });
      await Promise.allSettled([store.removeMember(org.id, a, b), store.removeMember(org.id, b, a)]);
      expect(await db.membership.count({ where: { organizationId: org.id, role: "OWNER" } })).toBe(1);
    }
  });
});
