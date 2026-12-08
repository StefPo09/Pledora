import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { NotFoundError, UnauthorizedError } from "../errors.js";
import type { Role } from "../lib/permissions.js";
import type { OrgStore } from "../orgs/store.js";
import type { AuthUser, TokenVerifier } from "./verifier.js";

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthUser;
    /** Set by requireMembership: the caller's VERIFIED role in the organization from the URL. */
    membership?: { orgId: string; role: Role };
  }
}

const orgIdParam = z.object({ orgId: z.uuid() });

export function createGuards(verifier: TokenVerifier, store: OrgStore) {
  /** 401 unless a valid Supabase access token is presented as `Authorization: Bearer <jwt>`. */
  async function authenticate(req: FastifyRequest): Promise<void> {
    const header = req.headers.authorization;
    const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null;
    if (!match?.[1]) throw new UnauthorizedError();
    req.auth = await verifier.verify(match[1]);
  }

  /**
   * Tenant guard. The organization comes from the URL but the ROLE never does: it is loaded from the
   * database for the authenticated user. Non-members get 404 (not 403) so organization IDs cannot be probed.
   */
  async function requireMembership(req: FastifyRequest): Promise<void> {
    await authenticate(req);
    const { orgId } = orgIdParam.parse(req.params);
    const membership = await store.getMembership(req.auth!.userId, orgId);
    if (!membership) throw new NotFoundError("organization");
    req.membership = { orgId, role: membership.role };
  }

  return { authenticate, requireMembership };
}
