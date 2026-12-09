import { randomUUID } from "node:crypto";
import { AlreadyMemberError, InvalidInvitationError, InvitationEmailMismatchError, NotFoundError } from "../../src/errors.js";
import type { Role } from "../../src/lib/permissions.js";
import type { InvitationStore, InvitationView, InviteRole } from "../../src/invitations/store.js";
import type { MemoryOrgStore } from "./memory-store.js";

interface Row {
  id: string; orgId: string; email: string; role: InviteRole; tokenHash: string; invitedById: string;
  expiresAt: Date; createdAt: Date; status: "PENDING" | "ACCEPTED" | "REVOKED";
}

/** In-memory InvitationStore sharing users/members with a MemoryOrgStore. Mirrors PrismaInvitationStore. */
export class MemoryInvitationStore implements InvitationStore {
  rows: Row[] = [];
  constructor(private readonly orgs: MemoryOrgStore) {}

  private view(r: Row): InvitationView {
    return { id: r.id, email: r.email, role: r.role, expiresAt: r.expiresAt, createdAt: r.createdAt };
  }

  async create(i: Parameters<InvitationStore["create"]>[0]) {
    const email = i.email.toLowerCase();
    const user = [...this.orgs.users.values()].find((u) => u.email.toLowerCase() === email);
    if (user && this.orgs.members.some((m) => m.userId === user.id && m.orgId === i.orgId)) throw new AlreadyMemberError();
    for (const r of this.rows) if (r.orgId === i.orgId && r.email === email && r.status === "PENDING") r.status = "REVOKED";
    const row: Row = { id: randomUUID(), orgId: i.orgId, email, role: i.role, tokenHash: i.tokenHash, invitedById: i.invitedById, expiresAt: i.expiresAt, createdAt: new Date(), status: "PENDING" };
    this.rows.push(row);
    this.orgs.activity.push({ orgId: i.orgId, actorId: i.invitedById, action: "invitation.created" });
    return this.view(row);
  }
  async listPending(orgId: string, now: Date) {
    return this.rows.filter((r) => r.orgId === orgId && r.status === "PENDING" && r.expiresAt > now).map((r) => this.view(r));
  }
  async revoke(orgId: string, actorId: string, invitationId: string) {
    const r = this.rows.find((x) => x.id === invitationId && x.orgId === orgId && x.status === "PENDING");
    if (!r) throw new NotFoundError("invitation");
    r.status = "REVOKED";
    this.orgs.activity.push({ orgId, actorId, action: "invitation.revoked" });
  }
  async accept(i: Parameters<InvitationStore["accept"]>[0]): Promise<{ orgId: string; role: Role }> {
    const r = this.rows.find((x) => x.tokenHash === i.tokenHash);
    if (!r || r.status !== "PENDING" || r.expiresAt <= i.now) throw new InvalidInvitationError();
    if (r.email !== i.email.toLowerCase()) throw new InvitationEmailMismatchError();
    r.status = "ACCEPTED";
    const existing = this.orgs.members.find((m) => m.userId === i.userId && m.orgId === r.orgId);
    if (!existing) this.orgs.members.push({ userId: i.userId, orgId: r.orgId, role: r.role, createdAt: new Date() });
    this.orgs.activity.push({ orgId: r.orgId, actorId: i.userId, action: "invitation.accepted" });
    return { orgId: r.orgId, role: existing?.role ?? r.role };
  }
}
