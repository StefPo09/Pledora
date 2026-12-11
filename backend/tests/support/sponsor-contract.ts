import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DuplicateSponsorError, NotFoundError, SponsorHasAgreementsError } from "../../src/errors.js";
import type { OrgStore } from "../../src/orgs/store.js";
import type { ListQuery, SponsorFields, SponsorStore } from "../../src/sponsors/store.js";

export interface SponsorHarness {
  orgs: OrgStore;
  sponsors: SponsorStore;
  /** Gives the sponsor an agreement (the real database enforces ON DELETE RESTRICT). */
  seedAgreement(orgId: string, sponsorId: string): Promise<void>;
}

const blank = (companyName: string, extra: Partial<SponsorFields> = {}): SponsorFields => ({
  companyName, industry: null, website: null, description: null, email: null, phone: null, address: null,
  internalNotes: null, status: "PROSPECT", ...extra,
});
const query = (extra: Partial<ListQuery> = {}): ListQuery => ({ sort: "companyName", order: "asc", page: 1, pageSize: 25, ...extra });
const contact = (name: string, extra: Partial<{ role: string | null; email: string | null; phone: string | null; isPrimary: boolean }> = {}) => ({
  name, role: null, email: null, phone: null, isPrimary: false, ...extra,
});

export function runSponsorContract(label: string, factory: () => Promise<SponsorHarness>) {
  async function setup() {
    const h = await factory();
    const mkOrg = async (name: string) => {
      const id = randomUUID();
      const email = `owner-${id.slice(0, 8)}@example.com`;
      await h.orgs.upsertUser({ id, email });
      const org = await h.orgs.createOrganization({ name, ownerId: id });
      return { userId: id, email, orgId: org.id };
    };
    const a = await mkOrg("Org A");
    const b = await mkOrg("Org B");
    return { h, a, b };
  }

  describe(`SponsorStore contract: ${label}`, () => {
    it("creates and reads a sponsor with all fields", async () => {
      const { h, a } = await setup();
      const created = await h.sponsors.create(a.orgId, a.userId, blank("Acme SRL", { industry: "Retail", website: "https://acme.example", status: "ACTIVE", internalNotes: "Met at fair" }));
      expect(created).toMatchObject({ companyName: "Acme SRL", industry: "Retail", status: "ACTIVE", internalNotes: "Met at fair", contacts: [] });
      expect(await h.sponsors.get(a.orgId, created.id)).toMatchObject({ id: created.id, companyName: "Acme SRL" });
      expect(await h.sponsors.count(a.orgId)).toBe(1);
    });

    it("forbids duplicate names within an organization, case-insensitively, but not across organizations", async () => {
      const { h, a, b } = await setup();
      await h.sponsors.create(a.orgId, a.userId, blank("Acme"));
      await expect(h.sponsors.create(a.orgId, a.userId, blank("ACME"))).rejects.toBeInstanceOf(DuplicateSponsorError);
      await expect(h.sponsors.create(b.orgId, b.userId, blank("Acme"))).resolves.toBeTruthy();
      const other = await h.sponsors.create(a.orgId, a.userId, blank("Globex"));
      await expect(h.sponsors.update(a.orgId, a.userId, other.id, { companyName: "acme" })).rejects.toBeInstanceOf(DuplicateSponsorError);
      await expect(h.sponsors.update(a.orgId, a.userId, other.id, { companyName: "Globex", industry: "Tech" })).resolves.toMatchObject({ industry: "Tech" });
    });

    it("updates only the given fields and clears with null", async () => {
      const { h, a } = await setup();
      const s = await h.sponsors.create(a.orgId, a.userId, blank("Acme", { industry: "Retail", email: "info@acme.example" }));
      const u = await h.sponsors.update(a.orgId, a.userId, s.id, { industry: null, status: "PAUSED" });
      expect(u).toMatchObject({ companyName: "Acme", industry: null, email: "info@acme.example", status: "PAUSED" });
    });

    describe("listing", () => {
      async function seed() {
        const ctx = await setup();
        const { h, a } = ctx;
        const mk = (n: string, x: Partial<SponsorFields> = {}) => h.sponsors.create(a.orgId, a.userId, blank(n, x));
        const alpha = await mk("Alpha Bank", { industry: "Finance", status: "ACTIVE", email: "hello@alpha.example" });
        const bravo = await mk("Bravo Foods", { industry: "Food", status: "PROSPECT" });
        const charlie = await mk("Charlie Tech", { industry: "Software", status: "FORMER" });
        const delta = await mk("100% Fit Gym", { industry: "Sport", status: "PAUSED" });
        await h.sponsors.addContact(a.orgId, a.userId, bravo.id, contact("Maria Ionescu", { email: "maria@bravo.example" }));
        return { ...ctx, alpha, bravo, charlie, delta };
      }
      const names = (r: { items: { companyName: string }[] }) => r.items.map((i) => i.companyName);

      it("sorts, paginates and reports the total", async () => {
        const { h, a } = await seed();
        expect(names(await h.sponsors.list(a.orgId, query({ sort: "companyName", order: "asc" })))).toEqual(["100% Fit Gym", "Alpha Bank", "Bravo Foods", "Charlie Tech"]);
        expect(names(await h.sponsors.list(a.orgId, query({ sort: "companyName", order: "desc" })))).toEqual(["Charlie Tech", "Bravo Foods", "Alpha Bank", "100% Fit Gym"]);
        const p2 = await h.sponsors.list(a.orgId, query({ page: 2, pageSize: 3 }));
        expect(names(p2)).toEqual(["Charlie Tech"]);
        expect(p2.total).toBe(4);
        expect(names(await h.sponsors.list(a.orgId, query({ page: 9 })))).toEqual([]);
      });

      it("sorts by status in definition order (prospect, active, paused, former)", async () => {
        const { h, a } = await seed();
        expect(names(await h.sponsors.list(a.orgId, query({ sort: "status" })))).toEqual(["Bravo Foods", "Alpha Bank", "100% Fit Gym", "Charlie Tech"]);
      });

      it("filters by status", async () => {
        const { h, a } = await seed();
        expect(names(await h.sponsors.list(a.orgId, query({ status: "ACTIVE" })))).toEqual(["Alpha Bank"]);
        expect((await h.sponsors.list(a.orgId, query({ status: "FORMER" }))).total).toBe(1);
      });

      it("searches company, industry, email and contact details, ignoring case", async () => {
        const { h, a } = await seed();
        expect(names(await h.sponsors.list(a.orgId, query({ q: "alpha" })))).toEqual(["Alpha Bank"]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "SOFTWARE" })))).toEqual(["Charlie Tech"]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "hello@alpha" })))).toEqual(["Alpha Bank"]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "ionescu" })))).toEqual(["Bravo Foods"]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "maria@bravo" })))).toEqual(["Bravo Foods"]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "zzz" })))).toEqual([]);
      });

      it("treats % and _ in the search text literally", async () => {
        const { h, a } = await seed();
        expect(names(await h.sponsors.list(a.orgId, query({ q: "%" })))).toEqual(["100% Fit Gym"]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "_" })))).toEqual([]);
        expect(names(await h.sponsors.list(a.orgId, query({ q: "100%" })))).toEqual(["100% Fit Gym"]);
      });

      it("shows contact count and the primary contact in the summary", async () => {
        const { h, a, bravo } = await seed();
        await h.sponsors.addContact(a.orgId, a.userId, bravo.id, contact("Second Person"));
        const row = (await h.sponsors.list(a.orgId, query({ q: "bravo" }))).items[0]!;
        expect(row).toMatchObject({ contactCount: 2, primaryContact: { name: "Maria Ionescu", email: "maria@bravo.example" } });
        const none = (await h.sponsors.list(a.orgId, query({ q: "alpha" }))).items[0]!;
        expect(none).toMatchObject({ contactCount: 0, primaryContact: null });
      });

      it("never lists another organization's sponsors", async () => {
        const { h, b } = await seed();
        expect((await h.sponsors.list(b.orgId, query())).total).toBe(0);
        expect((await h.sponsors.list(b.orgId, query({ q: "alpha" }))).items).toEqual([]);
      });
    });

    it("isolates tenants for every sponsor and contact operation", async () => {
      const { h, a, b } = await setup();
      const s = await h.sponsors.create(a.orgId, a.userId, blank("Secret Sponsor"));
      const c = await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("Hidden Person"));
      expect(await h.sponsors.get(b.orgId, s.id)).toBeNull();
      await expect(h.sponsors.update(b.orgId, b.userId, s.id, { companyName: "Hacked" })).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.sponsors.delete(b.orgId, b.userId, s.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.sponsors.addContact(b.orgId, b.userId, s.id, contact("Planted"))).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.sponsors.updateContact(b.orgId, b.userId, s.id, c.id, { name: "Hacked" })).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.sponsors.deleteContact(b.orgId, b.userId, s.id, c.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.sponsors.activity(b.orgId, s.id, 10)).rejects.toBeInstanceOf(NotFoundError);
      const intact = await h.sponsors.get(a.orgId, s.id);
      expect(intact?.companyName).toBe("Secret Sponsor");
      expect(intact?.contacts.map((x) => x.name)).toEqual(["Hidden Person"]);
    });

    it("does not let a contact be reached through a different sponsor's id", async () => {
      const { h, a } = await setup();
      const s1 = await h.sponsors.create(a.orgId, a.userId, blank("One"));
      const s2 = await h.sponsors.create(a.orgId, a.userId, blank("Two"));
      const c = await h.sponsors.addContact(a.orgId, a.userId, s1.id, contact("Person"));
      await expect(h.sponsors.updateContact(a.orgId, a.userId, s2.id, c.id, { name: "X" })).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.sponsors.deleteContact(a.orgId, a.userId, s2.id, c.id)).rejects.toBeInstanceOf(NotFoundError);
    });

    describe("contacts", () => {
      it("makes the first contact primary and keeps exactly one primary", async () => {
        const { h, a } = await setup();
        const s = await h.sponsors.create(a.orgId, a.userId, blank("Acme"));
        const c1 = await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("First"));
        expect(c1.isPrimary).toBe(true);
        const c2 = await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("Second"));
        expect(c2.isPrimary).toBe(false);
        const c3 = await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("Third", { isPrimary: true }));
        expect(c3.isPrimary).toBe(true);
        let d = (await h.sponsors.get(a.orgId, s.id))!;
        expect(d.contacts.filter((c) => c.isPrimary).map((c) => c.name)).toEqual(["Third"]);
        expect(d.contacts[0]!.name).toBe("Third"); // primary listed first
        await h.sponsors.updateContact(a.orgId, a.userId, s.id, c2.id, { isPrimary: true, role: "CMO" });
        d = (await h.sponsors.get(a.orgId, s.id))!;
        expect(d.contacts.filter((c) => c.isPrimary).map((c) => c.name)).toEqual(["Second"]);
        expect(d.contacts.find((c) => c.name === "Second")?.role).toBe("CMO");
      });

      it("deletes contacts and reports NotFound for unknown ones", async () => {
        const { h, a } = await setup();
        const s = await h.sponsors.create(a.orgId, a.userId, blank("Acme"));
        const c = await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("Gone"));
        await h.sponsors.deleteContact(a.orgId, a.userId, s.id, c.id);
        expect((await h.sponsors.get(a.orgId, s.id))!.contacts).toEqual([]);
        await expect(h.sponsors.deleteContact(a.orgId, a.userId, s.id, c.id)).rejects.toBeInstanceOf(NotFoundError);
        await expect(h.sponsors.updateContact(a.orgId, a.userId, s.id, randomUUID(), { name: "x" })).rejects.toBeInstanceOf(NotFoundError);
      });
    });

    describe("deleting", () => {
      it("removes the sponsor and its contacts", async () => {
        const { h, a } = await setup();
        const s = await h.sponsors.create(a.orgId, a.userId, blank("Acme"));
        await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("Someone"));
        await h.sponsors.delete(a.orgId, a.userId, s.id);
        expect(await h.sponsors.get(a.orgId, s.id)).toBeNull();
        expect(await h.sponsors.count(a.orgId)).toBe(0);
        await expect(h.sponsors.delete(a.orgId, a.userId, s.id)).rejects.toBeInstanceOf(NotFoundError);
      });

      it("refuses to delete a sponsor that has agreements", async () => {
        const { h, a } = await setup();
        const s = await h.sponsors.create(a.orgId, a.userId, blank("Acme"));
        await h.seedAgreement(a.orgId, s.id);
        await expect(h.sponsors.delete(a.orgId, a.userId, s.id)).rejects.toBeInstanceOf(SponsorHasAgreementsError);
        expect(await h.sponsors.get(a.orgId, s.id)).not.toBeNull();
      });
    });

    it("records activity newest-first with the actor", async () => {
      const { h, a } = await setup();
      const s = await h.sponsors.create(a.orgId, a.userId, blank("Acme"));
      await h.sponsors.update(a.orgId, a.userId, s.id, { industry: "Retail" });
      await h.sponsors.addContact(a.orgId, a.userId, s.id, contact("Someone"));
      const log = await h.sponsors.activity(a.orgId, s.id, 10);
      expect(log.map((l) => l.action)).toEqual(["sponsor.contact_added", "sponsor.updated", "sponsor.created"]);
      expect(log.every((l) => l.actorEmail === a.email)).toBe(true);
      expect(await h.sponsors.activity(a.orgId, s.id, 2)).toHaveLength(2);
    });
  });
}
