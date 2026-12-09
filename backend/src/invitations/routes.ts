import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { createGuards } from "../auth/guards.js";
import { buildInvitationEmail } from "../email/invitation-email.js";
import type { Mailer } from "../email/mailer.js";
import { NotFoundError } from "../errors.js";
import { assertCan } from "../lib/permissions.js";
import { assertWithinLimit, effectivePlan } from "../lib/plans.js";
import type { OrgStore } from "../orgs/store.js";
import type { InvitationStore } from "./store.js";
import { generateInvitationToken, hashInvitationToken } from "./token.js";

export const INVITATION_TTL_DAYS = 7;

const invParams = z.object({ orgId: z.uuid(), invitationId: z.uuid() });
const createBody = z.strictObject({
  email: z.email().max(254),
  // OWNER cannot be granted by invitation: promote an existing member instead.
  role: z.enum(["ADMIN", "MEMBER"]),
});
const acceptBody = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/) });

export interface InvitationRouteDeps {
  orgStore: OrgStore;
  invitations: InvitationStore;
  mailer: Mailer;
  guards: ReturnType<typeof createGuards>;
  now: () => Date;
  frontendOrigin: string;
  perMinute: number;
}

export function registerInvitationRoutes(app: FastifyInstance, d: InvitationRouteDeps): void {
  const { authenticate, requireMembership } = d.guards;
  const limit = { rateLimit: { max: d.perMinute, timeWindow: "1 minute" } };

  app.post("/v1/organizations/:orgId/invitations", { preHandler: requireMembership, config: limit }, async (req, reply) => {
    const { orgId, role: callerRole } = { orgId: req.membership!.orgId, role: req.membership!.role };
    assertCan(callerRole, "members:manage");
    const body = createBody.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const now = d.now();

    // Plan limit counts members plus other pending invitations (re-inviting the same email replaces one).
    const [members, pending, planInfo, org] = await Promise.all([
      d.orgStore.listMembers(orgId),
      d.invitations.listPending(orgId, now),
      d.orgStore.getPlan(orgId),
      d.orgStore.getOrganization(orgId),
    ]);
    if (!org) throw new NotFoundError("organization");
    const otherPending = pending.filter((p) => p.email !== email).length;
    assertWithinLimit(
      effectivePlan(planInfo.status, planInfo.plan),
      "maxMembers",
      members.length + otherPending + 1,
    );

    const { token, tokenHash } = generateInvitationToken();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
    const invitation = await d.invitations.create({
      orgId,
      email,
      role: body.role,
      tokenHash,
      invitedById: req.auth!.userId,
      expiresAt,
    });

    // The token travels only in the email, inside the URL fragment (never sent to servers or logged).
    const acceptUrl = `${d.frontendOrigin}/invitations/accept#token=${token}`;
    let emailSent = true;
    try {
      await d.mailer.send(
        buildInvitationEmail({ to: email, orgName: org.name, inviterEmail: req.auth!.email, role: body.role, acceptUrl, expiresAt }),
      );
    } catch (err) {
      emailSent = false;
      req.log.error({ reason: err instanceof Error ? err.message : "unknown" }, "invitation email failed");
    }
    return reply.code(201).send({ invitation, emailSent });
  });

  app.get("/v1/organizations/:orgId/invitations", { preHandler: requireMembership }, async (req) => {
    assertCan(req.membership!.role, "members:manage");
    return { invitations: await d.invitations.listPending(req.membership!.orgId, d.now()) };
  });

  app.delete("/v1/organizations/:orgId/invitations/:invitationId", { preHandler: requireMembership }, async (req, reply) => {
    assertCan(req.membership!.role, "members:manage");
    const { invitationId } = invParams.parse(req.params);
    await d.invitations.revoke(req.membership!.orgId, req.auth!.userId, invitationId);
    return reply.code(204).send();
  });

  // Not tied to an organization in the URL: the token identifies the invitation.
  app.post("/v1/invitations/accept", { preHandler: authenticate, config: limit }, async (req) => {
    const { token } = acceptBody.parse(req.body);
    const { userId, email } = req.auth!;
    await d.orgStore.upsertUser({ id: userId, email });
    const res = await d.invitations.accept({ tokenHash: hashInvitationToken(token), userId, email, now: d.now() });
    return { organizationId: res.orgId, role: res.role };
  });
}
