# Architecture

## Shape

Two independently deployable packages live in one repository:

```text
frontend/   Next.js UI. No business logic or database access.
backend/    Fastify API and Prisma. Owns data access, authorization, limits, uploads, AI calls, and billing.
```

The frontend may display pricing from `frontend/src/content/plans.ts`. The backend is the source of truth for
entitlements and enforcement.

## Authentication and tenancy

1. The frontend signs in with Supabase Auth and sends a bearer access token.
2. `backend/src/auth/verifier.ts` verifies the JWT against the Supabase project's JWKS, pins the issuer and
   `authenticated` audience, and validates the role, UUID subject, and email claims. `alg: none` and HS256
   public-key confusion are rejected; HS256 is only enabled when the legacy `SUPABASE_JWT_SECRET` is configured.
   Token failures return the same 401 response.
3. `backend/src/auth/guards.ts` loads the caller's organization membership and role from the database.
   Non-members receive 404, matching a nonexistent organization.
4. Route handlers authorize using the verified role; they do not trust roles supplied by clients.
5. `PrismaOrgStore` scopes data access to organization IDs. Owner demotion/removal locks owner rows inside a
   transaction so concurrent changes cannot leave an organization ownerless.

### Invitations

Creating an invitation generates a random token and stores only its SHA-256 hash. The link carries the token in
the URL fragment. Acceptance checks the invited email and conditionally claims the invitation in a transaction;
wrong-email attempts do not consume it, and concurrent acceptance cannot create duplicate memberships.
Email uses the `Mailer` interface: Resend when configured, console output in development, or an explicit
disabled-mailer failure in production. Delivery failures leave the invitation available and return
`emailSent: false`.

### Sponsor CRM

Sponsor routes require an organization membership and then restrict both reading and writing to owners and administrators.
Every sponsor and contact query is scoped to the verified organization. Sponsor changes write audit entries that record
the action and changed field names, not the values. Sponsors with agreements cannot be deleted.

### Frontend settings and legal pages

The members and organization-settings screens call the same guarded API used by other clients. Sponsor screens are hidden
from roles that cannot manage sponsors, while backend authorization remains authoritative. Theme preference is stored in
`localStorage` (`pledora:theme`); a small head script applies an explicit choice before first paint. Privacy and Terms pages
are drafts generated from operator-supplied facts and disclose active and planned data processors.

## Principles

1. **The server is the authority.** Every organization-owned action is authorized by the backend.
2. **Tenant isolation by construction.** Organization-owned records carry an organization ID and are queried within
   the verified organization.
3. **Derive volatile facts.** Status values such as overdue are derived rather than stored when possible.
4. **AI output is untrusted.** AI responses are parsed and validated before use and require human approval.
5. **Entitlements are server-side policy.** A lapsed subscription falls back to Starter.
6. **Evidence is private.** Evidence is restricted to private storage and validated before upload.
