import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LastOwnerError, NotFoundError } from "../../src/errors.js";
import type { OrgStore } from "../../src/orgs/store.js";

export async function newUser(store: OrgStore, label = "u") {
  const id = randomUUID();
  await store.upsertUser({ id, email: `${label}-${id}@example.com` });
  return id;
}

/** Behaviour every OrgStore implementation must share (memory fake and the real Prisma store). */
export function runStoreContract(label: string, factory: () => Promise<OrgStore>) {
  describe(`OrgStore contract: ${label}`, () => {
    it("creates an organization with the creator as its only OWNER", async () => {
      const s = await factory();
      const owner = await newUser(s);
      const org = await s.createOrganization({ name: "Club Alpha", ownerId: owner });
      expect(org.name).toBe("Club Alpha");
      expect(org.slug).toMatch(/^club-alpha-[0-9a-f]{6}$/);
      expect(await s.getMembership(owner, org.id)).toEqual({ role: "OWNER" });
      const members = await s.listMembers(org.id);
      expect(members.map((m) => [m.userId, m.role])).toEqual([[owner, "OWNER"]]);
      expect((await s.listForUser(owner)).map((o) => [o.id, o.role])).toEqual([[org.id, "OWNER"]]);
    });

    it("isolates tenants: no cross-organization visibility or mutation", async () => {
      const s = await factory();
      const [a, b] = [await newUser(s, "a"), await newUser(s, "b")];
      const orgA = await s.createOrganization({ name: "Org A", ownerId: a });
      const orgB = await s.createOrganization({ name: "Org B", ownerId: b });
      expect(await s.getMembership(b, orgA.id)).toBeNull();
      expect((await s.listForUser(b)).map((o) => o.id)).toEqual([orgB.id]);
      expect((await s.listMembers(orgB.id)).map((m) => m.userId)).toEqual([b]);
      // A is not a member of B: acting on A inside B's scope must fail, not touch A's membership.
      await expect(s.changeRole(orgB.id, b, a, "MEMBER")).rejects.toBeInstanceOf(NotFoundError);
      await expect(s.removeMember(orgB.id, b, a)).rejects.toBeInstanceOf(NotFoundError);
      expect(await s.getMembership(a, orgA.id)).toEqual({ role: "OWNER" });
    });

    it("keeps at least one owner (demote and remove)", async () => {
      const s = await factory();
      const owner = await newUser(s);
      const org = await s.createOrganization({ name: "Solo", ownerId: owner });
      await expect(s.changeRole(org.id, owner, owner, "MEMBER")).rejects.toBeInstanceOf(LastOwnerError);
      await expect(s.removeMember(org.id, owner, owner)).rejects.toBeInstanceOf(LastOwnerError);
      expect(await s.getMembership(owner, org.id)).toEqual({ role: "OWNER" });
    });

    it("allows demoting/removing an owner once another owner exists", async () => {
      const s = await factory();
      const [a, b] = [await newUser(s, "a"), await newUser(s, "b")];
      const org = await s.createOrganization({ name: "Duo", ownerId: a });
      // b joins via a direct membership insert path: promote after adding through store API
      await addMember(s, org.id, b);
      const promoted = await s.changeRole(org.id, a, b, "OWNER");
      expect(promoted.role).toBe("OWNER");
      expect((await s.changeRole(org.id, b, a, "ADMIN")).role).toBe("ADMIN");
      await s.removeMember(org.id, b, a);
      expect(await s.getMembership(a, org.id)).toBeNull();
    });

    it("throws NotFoundError for unknown members", async () => {
      const s = await factory();
      const owner = await newUser(s);
      const org = await s.createOrganization({ name: "X", ownerId: owner });
      const stranger = await newUser(s);
      await expect(s.changeRole(org.id, owner, stranger, "ADMIN")).rejects.toBeInstanceOf(NotFoundError);
      await expect(s.removeMember(org.id, owner, stranger)).rejects.toBeInstanceOf(NotFoundError);
    });

    it("updates only the given organization fields", async () => {
      const s = await factory();
      const owner = await newUser(s);
      const org = await s.createOrganization({ name: "Old", ownerId: owner });
      const updated = await s.updateOrganization(org.id, owner, { name: "New", website: "https://x.org" });
      expect(updated).toMatchObject({ name: "New", website: "https://x.org", description: null, slug: org.slug });
      expect((await s.updateOrganization(org.id, owner, { website: null })).website).toBeNull();
    });

    it("upsertUser is idempotent", async () => {
      const s = await factory();
      const id = randomUUID();
      await s.upsertUser({ id, email: `${id}@example.com` });
      await s.upsertUser({ id, email: `${id}@example.com` });
      const org = await s.createOrganization({ name: "Idem", ownerId: id });
      expect((await s.listMembers(org.id)).length).toBe(1);
    });
  });
}

/** Test-only: adds a plain MEMBER. Implementations expose this via the optional seed hook. */
async function addMember(s: OrgStore, orgId: string, userId: string) {
  const seed = (s as OrgStore & { __seedMember?: (o: string, u: string) => Promise<void> }).__seedMember;
  if (!seed) throw new Error("store under test must provide __seedMember");
  await seed.call(s, orgId, userId);
}
