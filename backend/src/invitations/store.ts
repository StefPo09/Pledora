import type { Role } from "../lib/permissions.js";

/** Ownership is granted by promoting an existing member, never by invitation. */
export type InviteRole = Exclude<Role, "OWNER">;

export interface InvitationView {
  id: string;
  email: string;
  role: InviteRole;
  expiresAt: Date;
  createdAt: Date;
}

/**
 * Data access for invitations. The raw token never reaches a store: callers pass its SHA-256 hash.
 * Emails are compared case-insensitively (stored lower-cased).
 */
export interface InvitationStore {
  /**
   * Creates a pending invitation, revoking any earlier pending one for the same organization and email
   * (this is how "resend" works).
   * @throws AlreadyMemberError if a user with that email is already a member.
   */
  create(input: {
    orgId: string;
    email: string;
    role: InviteRole;
    tokenHash: string;
    invitedById: string;
    expiresAt: Date;
  }): Promise<InvitationView>;

  /** Pending (not revoked/accepted) and not expired as of `now`. Never returns token data. */
  listPending(orgId: string, now: Date): Promise<InvitationView[]>;

  /** @throws NotFoundError if the invitation is not a pending invitation of this organization. */
  revoke(orgId: string, actorId: string, invitationId: string): Promise<void>;

  /**
   * Atomically consumes the invitation and creates the membership. An existing membership is never
   * downgraded or duplicated. A wrong-email attempt does NOT consume the token.
   * @throws InvalidInvitationError unknown/expired/revoked/used, InvitationEmailMismatchError wrong user.
   */
  accept(input: {
    tokenHash: string;
    userId: string;
    email: string;
    now: Date;
  }): Promise<{ orgId: string; role: Role }>;
}
