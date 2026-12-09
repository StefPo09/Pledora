import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { AlreadyMemberError, InvalidInvitationError, InvitationEmailMismatchError, NotFoundError } from "../errors.js";
import type { Role } from "../lib/permissions.js";
import type { InvitationStore, InvitationView, InviteRole } from "./store.js";

type Row = { id: string; email: string; role: Role; expiresAt: Date; createdAt: Date };

function view(r: Row): InvitationView {
  return { id: r.id, email: r.email, role: r.role as InviteRole, expiresAt: r.expiresAt, createdAt: r.createdAt };
}

export class PrismaInvitationStore implements InvitationStore {
  constructor(private readonly db: PrismaClient) {}

  async create(input: Parameters<InvitationStore["create"]>[0]): Promise<InvitationView> {
    const email = input.email.toLowerCase();
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { email }, select: { id: true } });
      if (user) {
        const member = await tx.membership.findUnique({
          where: { userId_organizationId: { userId: user.id, organizationId: input.orgId } },
          select: { id: true },
        });
        if (member) throw new AlreadyMemberError();
      }
      await tx.invitation.updateMany({
        where: { organizationId: input.orgId, email, status: "PENDING" },
        data: { status: "REVOKED" },
      });
      const inv = await tx.invitation.create({
        data: {
          organizationId: input.orgId,
          email,
          role: input.role,
          tokenHash: input.tokenHash,
          invitedById: input.invitedById,
          expiresAt: input.expiresAt,
        },
      });
      await tx.activityLog.create({
        data: {
          organizationId: input.orgId,
          actorId: input.invitedById,
          action: "invitation.created",
          entityType: "invitation",
          entityId: inv.id,
          metadata: { role: input.role },
        },
      });
      return view(inv);
    });
  }

  async listPending(orgId: string, now: Date): Promise<InvitationView[]> {
    const rows = await this.db.invitation.findMany({
      where: { organizationId: orgId, status: "PENDING", expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(view);
  }

  async revoke(orgId: string, actorId: string, invitationId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      // Scoped by organizationId so an ID from another tenant can never match.
      const res = await tx.invitation.updateMany({
        where: { id: invitationId, organizationId: orgId, status: "PENDING" },
        data: { status: "REVOKED" },
      });
      if (res.count !== 1) throw new NotFoundError("invitation");
      await tx.activityLog.create({
        data: { organizationId: orgId, actorId, action: "invitation.revoked", entityType: "invitation", entityId: invitationId },
      });
    });
  }

  async accept(input: Parameters<InvitationStore["accept"]>[0]): Promise<{ orgId: string; role: Role }> {
    return this.db.$transaction(async (tx) => {
      const inv = await tx.invitation.findUnique({ where: { tokenHash: input.tokenHash } });
      if (!inv || inv.status !== "PENDING" || inv.expiresAt <= input.now) throw new InvalidInvitationError();
      if (inv.email !== input.email.toLowerCase()) throw new InvitationEmailMismatchError();

      // Conditional claim: of two concurrent accepts, exactly one updates the row.
      const claimed = await tx.invitation.updateMany({
        where: { id: inv.id, status: "PENDING" },
        data: { status: "ACCEPTED" },
      });
      if (claimed.count !== 1) throw new InvalidInvitationError();

      const existing = await tx.membership.findUnique({
        where: { userId_organizationId: { userId: input.userId, organizationId: inv.organizationId } },
        select: { role: true },
      });
      if (!existing) {
        try {
          await tx.membership.create({
            data: { userId: input.userId, organizationId: inv.organizationId, role: inv.role },
          });
        } catch (err) {
          if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
        }
      }
      await tx.activityLog.create({
        data: {
          organizationId: inv.organizationId,
          actorId: input.userId,
          action: "invitation.accepted",
          entityType: "invitation",
          entityId: inv.id,
        },
      });
      return { orgId: inv.organizationId, role: existing?.role ?? inv.role };
    });
  }
}
