import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { createGuards } from "./auth/guards.js";
import type { TokenVerifier } from "./auth/verifier.js";
import type { AppConfig } from "./config.js";
import {
  AlreadyMemberError,
  InvalidInvitationError,
  DuplicateSponsorError,
  InvitationEmailMismatchError,
  LastOwnerError,
  NotFoundError,
  SponsorHasAgreementsError,
  UnauthorizedError,
} from "./errors.js";
import type { Mailer } from "./email/mailer.js";
import { registerInvitationRoutes } from "./invitations/routes.js";
import type { InvitationStore } from "./invitations/store.js";
import { PlanLimitError } from "./lib/plans.js";
import { ForbiddenError } from "./lib/permissions.js";
import { registerOrgRoutes } from "./orgs/routes.js";
import type { OrgStore } from "./orgs/store.js";
import { registerSponsorRoutes } from "./sponsors/routes.js";
import type { SponsorStore } from "./sponsors/store.js";

export interface AppDeps {
  verifier: TokenVerifier;
  orgStore: OrgStore;
  invitationStore: InvitationStore;
  sponsorStore: SponsorStore;
  mailer: Mailer;
  /** Injectable clock (tests). */
  now?: () => Date;
}

export async function buildApp(
  config: Pick<AppConfig, "FRONTEND_URL" | "NODE_ENV">,
  deps: AppDeps,
  opts: { createOrgPerMinute?: number } = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.NODE_ENV === "test" ? false : { redact: ["req.headers.authorization", "req.headers.cookie"] },
    // Reject oversized bodies early. File uploads will use a dedicated, separately limited route.
    bodyLimit: 1_048_576,
    // Required for correct per-client rate limiting behind a proxy (Render/Railway/Fly set X-Forwarded-For).
    trustProxy: config.NODE_ENV === "production",
  });

  await app.register(helmet);
  // Only the configured frontend origin may call the API from a browser.
  await app.register(cors, {
    origin: [new URL(config.FRONTEND_URL).origin],
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });
  await app.register(rateLimit, { max: config.NODE_ENV === "test" ? 100_000 : 120, timeWindow: "1 minute" });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof UnauthorizedError) return reply.code(401).send({ error: "unauthorized" });
    if (err instanceof ForbiddenError) return reply.code(403).send({ error: "forbidden" });
    if (err instanceof NotFoundError) return reply.code(404).send({ error: "not_found" });
    if (err instanceof LastOwnerError) return reply.code(409).send({ error: "last_owner", message: err.message });
    if (err instanceof AlreadyMemberError) return reply.code(409).send({ error: "already_member", message: err.message });
    if (err instanceof InvalidInvitationError) return reply.code(404).send({ error: "invalid_invitation", message: err.message });
    if (err instanceof InvitationEmailMismatchError) {
      return reply.code(403).send({ error: "invitation_email_mismatch", message: err.message });
    }
    if (err instanceof DuplicateSponsorError) return reply.code(409).send({ error: "duplicate_sponsor", message: err.message });
    if (err instanceof SponsorHasAgreementsError) return reply.code(409).send({ error: "sponsor_has_agreements", message: err.message });
    if (err instanceof PlanLimitError) return reply.code(402).send({ error: "plan_limit", message: err.message });
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: "validation_error",
        issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
    }
    // Framework errors with a 4xx status (bad JSON, payload too large, rate limited).
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) return reply.code(status).send({ error: "request_error" });
    req.log.error(err);
    return reply.code(500).send({ error: "internal_error" });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not_found" }));

  app.get("/health", async () => ({ status: "ok" }));

  const guards = createGuards(deps.verifier, deps.orgStore);
  registerInvitationRoutes(app, {
    orgStore: deps.orgStore,
    invitations: deps.invitationStore,
    mailer: deps.mailer,
    guards,
    now: deps.now ?? (() => new Date()),
    frontendOrigin: new URL(config.FRONTEND_URL).origin,
    perMinute: config.NODE_ENV === "test" ? 100_000 : 20,
  });
  registerSponsorRoutes(app, { sponsors: deps.sponsorStore, orgStore: deps.orgStore, guards });
  registerOrgRoutes(app, deps.orgStore, guards, {
    // Creating organizations is rare for real users, so it gets a much tighter limit than other routes.
    createOrgPerMinute: opts.createOrgPerMinute ?? (config.NODE_ENV === "test" ? 100_000 : 10),
  });

  return app;
}
