import type { Role } from "../lib/permissions.js";
import type { PlanId } from "../lib/plans.js";

export interface OrgRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  website: string | null;
}

export interface OrgWithRole extends OrgRecord {
  role: Role;
}

export interface MemberView {
  userId: string;
  email: string;
  name: string | null;
  role: Role;
  joinedAt: Date;
}

export interface OrgPatch {
  name?: string;
  description?: string | null;
  website?: string | null;
}

/**
 * Data access for organizations and memberships. Implementations must be safe against
 * concurrent callers: changeRole/removeMember may never leave an organization with no owner.
 * Callers (routes) are responsible for authorization; the store only enforces data invariants.
 * Every method that takes `orgId` only ever touches rows of that organization.
 */
export interface OrgStore {
  upsertUser(user: { id: string; email: string; name?: string | null }): Promise<void>;
  /** Creates the org, makes `ownerId` its OWNER and gives it a Starter subscription, atomically. */
  createOrganization(input: { name: string; ownerId: string }): Promise<OrgRecord>;
  listForUser(userId: string): Promise<OrgWithRole[]>;
  /** The organization's stored plan and subscription status (Starter/ACTIVE if it has no subscription row). */
  getPlan(orgId: string): Promise<{ plan: PlanId; status: string }>;
  getMembership(userId: string, orgId: string): Promise<{ role: Role } | null>;
  getOrganization(orgId: string): Promise<OrgRecord | null>;
  updateOrganization(orgId: string, actorId: string, patch: OrgPatch): Promise<OrgRecord>;
  listMembers(orgId: string): Promise<MemberView[]>;
  /** @throws NotFoundError if target is not a member, LastOwnerError if it would remove the last owner. */
  changeRole(orgId: string, actorId: string, targetUserId: string, role: Role): Promise<MemberView>;
  /** @throws NotFoundError if target is not a member, LastOwnerError if it would remove the last owner. */
  removeMember(orgId: string, actorId: string, targetUserId: string): Promise<void>;
}
