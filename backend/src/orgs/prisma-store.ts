import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { LastOwnerError, NotFoundError } from "../errors.js";
import type { Role } from "../lib/permissions.js";
import type { PlanId } from "../lib/plans.js";
import { makeSlug } from "./slug.js";
import type { MemberView, OrgPatch, OrgRecord, OrgStore, OrgWithRole } from "./store.js";

export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

type Tx = Prisma.TransactionClient;

const orgSelect = { id: true, name: true, slug: true, description: true, website: true } as const;

export class PrismaOrgStore implements OrgStore {
  constructor(private readonly db: PrismaClient) {}

  async upsertUser(user: { id: string; email: string; name?: string | null }): Promise<void> {
    await this.db.user.upsert({
      where: { id: user.id },
      create: { id: user.id, email: user.email, name: user.name ?? null },
      update: { email: user.email },
    });
  }

  async createOrganization(input: { name: string; ownerId: string }): Promise<OrgRecord> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(async (tx) => {
          const org = await tx.organization.create({
            data: {
              name: input.name,
              slug: makeSlug(input.name),
              memberships: { create: { userId: input.ownerId, role: "OWNER" } },
              subscription: { create: { plan: "STARTER" } },
            },
            select: orgSelect,
          });
          await tx.activityLog.create({
            data: {
              organizationId: org.id,
              actorId: input.ownerId,
              action: "organization.created",
              entityType: "organization",
              entityId: org.id,
            },
          });
          return org;
        });
      } catch (err) {
        // Slug collision (random suffix): retry with a new suffix.
        const isSlugClash = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
        if (!isSlugClash || attempt >= 2) throw err;
      }
    }
  }

  async listForUser(userId: string): Promise<OrgWithRole[]> {
    const rows = await this.db.membership.findMany({
      where: { userId },
      include: { organization: { select: orgSelect } },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((m) => ({ ...m.organization, role: m.role }));
  }

  async getPlan(orgId: string): Promise<{ plan: PlanId; status: string }> {
    const sub = await this.db.subscription.findUnique({
      where: { organizationId: orgId },
      select: { plan: true, status: true },
    });
    return sub ?? { plan: "STARTER", status: "ACTIVE" };
  }

  async getMembership(userId: string, orgId: string): Promise<{ role: Role } | null> {
    const m = await this.db.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
      select: { role: true },
    });
    return m;
  }

  getOrganization(orgId: string): Promise<OrgRecord | null> {
    return this.db.organization.findUnique({ where: { id: orgId }, select: orgSelect });
  }

  async updateOrganization(orgId: string, actorId: string, patch: OrgPatch): Promise<OrgRecord> {
    return this.db.$transaction(async (tx) => {
      const org = await tx.organization.update({ where: { id: orgId }, data: patch, select: orgSelect });
      await tx.activityLog.create({
        data: {
          organizationId: orgId,
          actorId,
          action: "organization.updated",
          entityType: "organization",
          entityId: orgId,
          metadata: { fields: Object.keys(patch) },
        },
      });
      return org;
    });
  }

  async listMembers(orgId: string): Promise<MemberView[]> {
    const rows = await this.db.membership.findMany({
      where: { organizationId: orgId },
      include: { user: { select: { email: true, name: true } } },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((m) => ({
      userId: m.userId,
      email: m.user.email,
      name: m.user.name,
      role: m.role,
      joinedAt: m.createdAt,
    }));
  }

  async changeRole(orgId: string, actorId: string, targetUserId: string, role: Role): Promise<MemberView> {
    return this.db.$transaction(async (tx) => {
      const ownerIds = await lockOwners(tx, orgId);
      const target = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: targetUserId, organizationId: orgId } },
        include: { user: { select: { email: true, name: true } } },
      });
      if (!target) throw new NotFoundError("member");
      if (target.role === "OWNER" && role !== "OWNER" && ownerIds.every((id) => id === target.id)) {
        throw new LastOwnerError();
      }
      const updated = await tx.membership.update({ where: { id: target.id }, data: { role } });
      await tx.activityLog.create({
        data: {
          organizationId: orgId,
          actorId,
          action: "member.role_changed",
          entityType: "membership",
          entityId: target.id,
          metadata: { userId: targetUserId, from: target.role, to: role },
        },
      });
      return {
        userId: targetUserId,
        email: target.user.email,
        name: target.user.name,
        role: updated.role,
        joinedAt: updated.createdAt,
      };
    });
  }

  async removeMember(orgId: string, actorId: string, targetUserId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const ownerIds = await lockOwners(tx, orgId);
      const target = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: targetUserId, organizationId: orgId } },
      });
      if (!target) throw new NotFoundError("member");
      if (target.role === "OWNER" && ownerIds.every((id) => id === target.id)) throw new LastOwnerError();
      await tx.membership.delete({ where: { id: target.id } });
      await tx.activityLog.create({
        data: {
          organizationId: orgId,
          actorId,
          action: "member.removed",
          entityType: "membership",
          entityId: target.id,
          metadata: { userId: targetUserId, role: target.role },
        },
      });
    });
  }
}

/**
 * Row-locks the organization's owner memberships for the rest of the transaction. Concurrent
 * demotions/removals of owners therefore serialize, and each re-evaluates who is still an owner
 * after the previous one commits, so two owners can never remove each other at the same time.
 */
async function lockOwners(tx: Tx, orgId: string): Promise<string[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM memberships
    WHERE "organizationId" = ${orgId}::uuid AND role = 'OWNER'
    FOR UPDATE`;
  return rows.map((r) => r.id);
}
