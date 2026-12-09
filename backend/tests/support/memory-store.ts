import { randomUUID } from "node:crypto";
import { LastOwnerError, NotFoundError } from "../../src/errors.js";
import type { Role } from "../../src/lib/permissions.js";
import type { PlanId } from "../../src/lib/plans.js";
import { makeSlug } from "../../src/orgs/slug.js";
import type { MemberView, OrgPatch, OrgRecord, OrgStore, OrgWithRole } from "../../src/orgs/store.js";

interface UserRow { id: string; email: string; name: string | null }
export interface MemRow { userId: string; orgId: string; role: Role; createdAt: Date }

/** In-memory OrgStore for fast route tests. Must behave like PrismaOrgStore (see store-contract). */
export class MemoryOrgStore implements OrgStore {
  users = new Map<string, UserRow>();
  orgs = new Map<string, OrgRecord>();
  members: MemRow[] = [];
  activity: { orgId: string; actorId: string; action: string }[] = [];
  plans = new Map<string, { plan: PlanId; status: string }>();

  async upsertUser(u: { id: string; email: string; name?: string | null }) {
    const prev = this.users.get(u.id);
    this.users.set(u.id, { id: u.id, email: u.email, name: prev?.name ?? u.name ?? null });
  }
  async createOrganization(input: { name: string; ownerId: string }) {
    if (!this.users.has(input.ownerId)) throw new Error("FK violation: owner does not exist");
    const org: OrgRecord = { id: randomUUID(), name: input.name, slug: makeSlug(input.name), description: null, website: null };
    this.orgs.set(org.id, org);
    this.members.push({ userId: input.ownerId, orgId: org.id, role: "OWNER", createdAt: new Date() });
    this.activity.push({ orgId: org.id, actorId: input.ownerId, action: "organization.created" });
    return org;
  }
  async listForUser(userId: string): Promise<OrgWithRole[]> {
    return this.members
      .filter((m) => m.userId === userId)
      .map((m) => ({ ...this.orgs.get(m.orgId)!, role: m.role }));
  }
  async getPlan(orgId: string) {
    return this.plans.get(orgId) ?? { plan: "STARTER" as PlanId, status: "ACTIVE" };
  }
  async getMembership(userId: string, orgId: string) {
    const m = this.members.find((x) => x.userId === userId && x.orgId === orgId);
    return m ? { role: m.role } : null;
  }
  async getOrganization(orgId: string) {
    return this.orgs.get(orgId) ?? null;
  }
  async updateOrganization(orgId: string, actorId: string, patch: OrgPatch) {
    const org = this.orgs.get(orgId);
    if (!org) throw new NotFoundError("organization");
    const next = { ...org, ...patch };
    this.orgs.set(orgId, next);
    this.activity.push({ orgId, actorId, action: "organization.updated" });
    return next;
  }
  private view(m: MemRow): MemberView {
    const u = this.users.get(m.userId)!;
    return { userId: m.userId, email: u.email, name: u.name, role: m.role, joinedAt: m.createdAt };
  }
  async listMembers(orgId: string) {
    return this.members.filter((m) => m.orgId === orgId).map((m) => this.view(m));
  }
  async changeRole(orgId: string, actorId: string, targetUserId: string, role: Role) {
    const m = this.members.find((x) => x.userId === targetUserId && x.orgId === orgId);
    if (!m) throw new NotFoundError("member");
    const owners = this.members.filter((x) => x.orgId === orgId && x.role === "OWNER");
    if (m.role === "OWNER" && role !== "OWNER" && owners.length === 1) throw new LastOwnerError();
    m.role = role;
    this.activity.push({ orgId, actorId, action: "member.role_changed" });
    return this.view(m);
  }
  async removeMember(orgId: string, actorId: string, targetUserId: string) {
    const i = this.members.findIndex((x) => x.userId === targetUserId && x.orgId === orgId);
    if (i < 0) throw new NotFoundError("member");
    const m = this.members[i]!;
    const owners = this.members.filter((x) => x.orgId === orgId && x.role === "OWNER");
    if (m.role === "OWNER" && owners.length === 1) throw new LastOwnerError();
    this.members.splice(i, 1);
    this.activity.push({ orgId, actorId, action: "member.removed" });
  }
}
