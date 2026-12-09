import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AlreadyMemberError, InvalidInvitationError, InvitationEmailMismatchError, NotFoundError } from "../../src/errors.js";
import type { InvitationStore, InviteRole } from "../../src/invitations/store.js";
import { generateInvitationToken } from "../../src/invitations/token.js";
import type { Role } from "../../src/lib/permissions.js";
import type { OrgStore } from "../../src/orgs/store.js";

export interface InvitationHarness {
  orgs: OrgStore;
  invs: InvitationStore;
  /** Adds an existing user to an org with the given role, bypassing invitations. */
  seedMember(orgId: string, userId: string, role: Role): Promise<void>;
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T12:00:00Z");
const later = (days: number) => new Date(NOW.getTime() + days * DAY);

export function runInvitationContract(label: string, factory: () => Promise<InvitationHarness>) {
  async function user(h: InvitationHarness, name = "u") {
    const id = randomUUID();
    const email = `${name}-${id.slice(0, 8)}@example.com`;
    await h.orgs.upsertUser({ id, email });
    return { id, email };
  }
  async function setup() {
    const h = await factory();
    const owner = await user(h, "owner");
    const org = await h.orgs.createOrganization({ name: "Inv Org", ownerId: owner.id });
    const invite = async (email: string, role: InviteRole = "MEMBER", expiresAt = later(7)) => {
      const t = generateInvitationToken();
      const inv = await h.invs.create({ orgId: org.id, email, role, tokenHash: t.tokenHash, invitedById: owner.id, expiresAt });
      return { ...t, inv };
    };
    return { h, owner, org, invite, user: (n?: string) => user(h, n) };
  }

  describe(`InvitationStore contract: ${label}`, () => {
    it("creates and lists a pending invitation without any token data", async () => {
      const { h, org, invite } = await setup();
      const { inv } = await invite("New.Person@Example.com", "ADMIN");
      expect(inv).toMatchObject({ email: "new.person@example.com", role: "ADMIN" });
      const list = await h.invs.listPending(org.id, NOW);
      expect(list).toHaveLength(1);
      expect(Object.keys(list[0]!).sort()).toEqual(["createdAt", "email", "expiresAt", "id", "role"]);
    });

    it("hides expired invitations from the pending list", async () => {
      const { h, org, invite } = await setup();
      await invite("late@example.com", "MEMBER", later(7));
      expect(await h.invs.listPending(org.id, later(8))).toHaveLength(0);
    });

    it("re-inviting replaces the earlier invitation: the old token stops working", async () => {
      const { h, org, invite, user } = await setup();
      const invitee = await user("p");
      const first = await invite(invitee.email);
      const second = await invite(invitee.email);
      expect(await h.invs.listPending(org.id, NOW)).toHaveLength(1);
      await expect(h.invs.accept({ tokenHash: first.tokenHash, userId: invitee.id, email: invitee.email, now: NOW })).rejects.toBeInstanceOf(InvalidInvitationError);
      expect((await h.invs.accept({ tokenHash: second.tokenHash, userId: invitee.id, email: invitee.email, now: NOW })).orgId).toBe(org.id);
    });

    it("refuses to invite someone who is already a member", async () => {
      const { invite, owner } = await setup();
      await expect(invite(owner.email)).rejects.toBeInstanceOf(AlreadyMemberError);
    });

    it("accept creates the membership with the invited role and consumes the token", async () => {
      const { h, org, invite, user } = await setup();
      const p = await user("p");
      const { tokenHash } = await invite(p.email, "ADMIN");
      expect(await h.invs.accept({ tokenHash, userId: p.id, email: p.email.toUpperCase(), now: NOW })).toEqual({ orgId: org.id, role: "ADMIN" });
      expect(await h.orgs.getMembership(p.id, org.id)).toEqual({ role: "ADMIN" });
      expect(await h.invs.listPending(org.id, NOW)).toHaveLength(0);
      await expect(h.invs.accept({ tokenHash, userId: p.id, email: p.email, now: NOW })).rejects.toBeInstanceOf(InvalidInvitationError);
    });

    it("a wrong-email attempt is rejected and does NOT consume the token", async () => {
      const { h, org, invite, user } = await setup();
      const [right, wrong] = [await user("right"), await user("wrong")];
      const { tokenHash } = await invite(right.email);
      await expect(h.invs.accept({ tokenHash, userId: wrong.id, email: wrong.email, now: NOW })).rejects.toBeInstanceOf(InvitationEmailMismatchError);
      expect(await h.orgs.getMembership(wrong.id, org.id)).toBeNull();
      expect((await h.invs.accept({ tokenHash, userId: right.id, email: right.email, now: NOW })).orgId).toBe(org.id);
    });

    it("rejects unknown and expired tokens", async () => {
      const { h, invite, user } = await setup();
      const p = await user("p");
      const { tokenHash } = await invite(p.email, "MEMBER", later(7));
      await expect(h.invs.accept({ tokenHash: "nope", userId: p.id, email: p.email, now: NOW })).rejects.toBeInstanceOf(InvalidInvitationError);
      await expect(h.invs.accept({ tokenHash, userId: p.id, email: p.email, now: later(7) })).rejects.toBeInstanceOf(InvalidInvitationError);
    });

    it("accepting never downgrades or duplicates an existing membership", async () => {
      const { h, org, invite, user } = await setup();
      const p = await user("p");
      const { tokenHash } = await invite(p.email, "MEMBER");
      await h.seedMember(org.id, p.id, "ADMIN");
      expect((await h.invs.accept({ tokenHash, userId: p.id, email: p.email, now: NOW })).role).toBe("ADMIN");
      expect((await h.orgs.listMembers(org.id)).filter((m) => m.userId === p.id)).toHaveLength(1);
    });

    it("revoke invalidates the token; unknown or cross-tenant ids are NotFound", async () => {
      const { h, org, owner, invite, user } = await setup();
      const p = await user("p");
      const { tokenHash, inv } = await invite(p.email);
      const other = await user("o2");
      const otherOrg = await h.orgs.createOrganization({ name: "Other Org", ownerId: other.id });
      // Revoking org A's invitation while scoped to org B must fail and change nothing.
      await expect(h.invs.revoke(otherOrg.id, other.id, inv.id)).rejects.toBeInstanceOf(NotFoundError);
      expect(await h.invs.listPending(org.id, NOW)).toHaveLength(1);
      await h.invs.revoke(org.id, owner.id, inv.id);
      await expect(h.invs.accept({ tokenHash, userId: p.id, email: p.email, now: NOW })).rejects.toBeInstanceOf(InvalidInvitationError);
      await expect(h.invs.revoke(org.id, owner.id, inv.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(h.invs.revoke(org.id, owner.id, randomUUID())).rejects.toBeInstanceOf(NotFoundError);
    });
  });
}
