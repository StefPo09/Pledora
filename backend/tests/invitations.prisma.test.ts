import { afterAll, describe, expect, it } from "vitest";
import { InvalidInvitationError } from "../src/errors.js";
import { PrismaInvitationStore } from "../src/invitations/prisma-store.js";
import { generateInvitationToken } from "../src/invitations/token.js";
import { createPrismaClient, PrismaOrgStore } from "../src/orgs/prisma-store.js";
import { runInvitationContract } from "./support/invitation-contract.js";
import { newUser } from "./support/store-contract.js";

// Real-Postgres tests; skipped unless TEST_DATABASE_URL is set (the schema there is dropped and recreated once by tests/support/global-setup.ts).
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("PrismaInvitationStore (real Postgres)", () => {
  const db = createPrismaClient(url ?? "postgresql://unused");
  const orgs = new PrismaOrgStore(db);
  const invs = new PrismaInvitationStore(db);

  afterAll(async () => {
    await db.$disconnect();
  });

  runInvitationContract("prisma", async () => ({
    orgs,
    invs,
    seedMember: async (organizationId, userId, role) => {
      await db.membership.create({ data: { organizationId, userId, role } });
    },
  }));

  async function pendingInvite(email: string) {
    const owner = await newUser(orgs, "owner");
    const org = await orgs.createOrganization({ name: "Race Org", ownerId: owner });
    const t = generateInvitationToken();
    const inv = await invs.create({ orgId: org.id, email, role: "MEMBER", tokenHash: t.tokenHash, invitedById: owner, expiresAt: new Date(Date.now() + 86_400_000) });
    return { owner, org, inv, ...t };
  }

  it("stores only the token hash, never the raw token", async () => {
    const { inv, token, tokenHash } = await pendingInvite("hash@example.com");
    const row = await db.invitation.findUniqueOrThrow({ where: { id: inv.id } });
    expect(row.tokenHash).toBe(tokenHash);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it("concurrent accepts of one token: exactly one succeeds and one membership exists", async () => {
    for (let i = 0; i < 10; i++) {
      const email = `race${i}-${Date.now()}@example.com`;
      const { org, tokenHash } = await pendingInvite(email);
      const u = await newUser(orgs, "race");
      // Same invited email, two concurrent requests (e.g. a double-click or replayed request).
      await db.user.update({ where: { id: u }, data: { email } });
      const results = await Promise.allSettled([
        invs.accept({ tokenHash, userId: u, email, now: new Date() }),
        invs.accept({ tokenHash, userId: u, email, now: new Date() }),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const rejected = results.find((r) => r.status === "rejected");
      expect(rejected && "reason" in rejected && rejected.reason).toBeInstanceOf(InvalidInvitationError);
      expect(await db.membership.count({ where: { organizationId: org.id, userId: u } })).toBe(1);
    }
  });

  it("writes audit entries for create, accept and revoke", async () => {
    const { org, owner, inv, tokenHash } = await pendingInvite("audit@example.com");
    const u = await newUser(orgs, "aud");
    await db.user.update({ where: { id: u }, data: { email: "audit@example.com" } });
    await invs.accept({ tokenHash, userId: u, email: "audit@example.com", now: new Date() });
    const t2 = generateInvitationToken();
    const second = await invs.create({ orgId: org.id, email: "second@example.com", role: "MEMBER", tokenHash: t2.tokenHash, invitedById: owner, expiresAt: new Date(Date.now() + 86_400_000) });
    await invs.revoke(org.id, owner, second.id);
    const actions = (await db.activityLog.findMany({ where: { organizationId: org.id }, orderBy: { createdAt: "asc" } })).map((l) => l.action);
    expect(actions).toEqual(["organization.created", "invitation.created", "invitation.accepted", "invitation.created", "invitation.revoked"]);
    expect(inv.id).toBeTruthy();
  });

  it("reads the plan from the subscription row", async () => {
    const owner = await newUser(orgs, "plan");
    const org = await orgs.createOrganization({ name: "Plan Org", ownerId: owner });
    expect(await orgs.getPlan(org.id)).toEqual({ plan: "STARTER", status: "ACTIVE" });
    await db.subscription.update({ where: { organizationId: org.id }, data: { plan: "PROFESSIONAL", status: "PAST_DUE" } });
    expect(await orgs.getPlan(org.id)).toEqual({ plan: "PROFESSIONAL", status: "PAST_DUE" });
  });
});
