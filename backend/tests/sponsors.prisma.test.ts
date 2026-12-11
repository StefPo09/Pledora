import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient, PrismaOrgStore } from "../src/orgs/prisma-store.js";
import { PrismaSponsorStore } from "../src/sponsors/prisma-store.js";
import { runSponsorContract } from "./support/sponsor-contract.js";

// Real-Postgres tests; skipped unless TEST_DATABASE_URL is set (schema created once by tests/support/global-setup.ts).
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("PrismaSponsorStore (real Postgres)", () => {
  const db = createPrismaClient(url ?? "postgresql://unused");
  const orgs = new PrismaOrgStore(db);
  const sponsors = new PrismaSponsorStore(db);
  afterAll(async () => {
    await db.$disconnect();
  });

  runSponsorContract("prisma", async () => ({
    orgs,
    sponsors,
    seedAgreement: async (organizationId, sponsorId) => {
      await db.agreement.create({ data: { organizationId, sponsorId, title: "Season sponsorship" } });
    },
  }));

  async function fixture() {
    const owner = await db.user.create({ data: { email: `o-${Math.random().toString(36).slice(2)}@example.com` } });
    const org = await orgs.createOrganization({ name: "Audit Org", ownerId: owner.id });
    return { owner, org };
  }
  const blank = { industry: null, website: null, description: null, email: null, phone: null, address: null, internalNotes: null, status: "PROSPECT" as const };

  it("audit entries record which fields changed, never their values (no personal data in logs)", async () => {
    const { owner, org } = await fixture();
    const s = await sponsors.create(org.id, owner.id, { ...blank, companyName: "Private Co", email: "secret@private.example" });
    await sponsors.update(org.id, owner.id, s.id, { internalNotes: "very confidential note", email: "new-secret@private.example" });
    const c = await sponsors.addContact(org.id, owner.id, s.id, { name: "Jane Roe", role: null, email: "jane@private.example", phone: "+40 700 000 000", isPrimary: false });
    await sponsors.updateContact(org.id, owner.id, s.id, c.id, { phone: "+40 711 111 111" });
    const logs = await db.activityLog.findMany({ where: { organizationId: org.id, entityType: "sponsor" } });
    const dump = JSON.stringify(logs);
    for (const secret of ["secret@private", "confidential", "Jane Roe", "jane@private", "+40 7"]) expect(dump).not.toContain(secret);
    const updated = logs.find((l) => l.action === "sponsor.updated");
    expect(updated?.metadata).toEqual({ fields: ["internalNotes", "email"] });
  });

  it("deleting a sponsor leaves its audit trail in the organization log", async () => {
    const { owner, org } = await fixture();
    const s = await sponsors.create(org.id, owner.id, { ...blank, companyName: "Temp Co" });
    await sponsors.delete(org.id, owner.id, s.id);
    const actions = (await db.activityLog.findMany({ where: { organizationId: org.id, entityId: s.id }, orderBy: { createdAt: "asc" } })).map((l) => l.action);
    expect(actions).toEqual(["sponsor.created", "sponsor.deleted"]);
  });

  it("the database itself refuses to delete a sponsor that has agreements (ON DELETE RESTRICT)", async () => {
    const { owner, org } = await fixture();
    const s = await sponsors.create(org.id, owner.id, { ...blank, companyName: "Contracted Co" });
    await db.agreement.create({ data: { organizationId: org.id, sponsorId: s.id, title: "Deal" } });
    await expect(db.sponsor.delete({ where: { id: s.id } })).rejects.toThrow();
  });

  it("concurrent creates of the same name yield exactly one sponsor", async () => {
    const { owner, org } = await fixture();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => sponsors.create(org.id, owner.id, { ...blank, companyName: "Race Co" })));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect(await db.sponsor.count({ where: { organizationId: org.id, companyName: "Race Co" } })).toBe(1);
  });
});
