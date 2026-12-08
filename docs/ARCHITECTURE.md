# Architecture

## Shape

Two independently deployable packages live in one repository:

```text
frontend/   Next.js UI. No business logic or database access.
backend/    Fastify API and Prisma. Owns data access, authorization, limits, uploads, AI calls, and billing.
```

The frontend may display pricing from `frontend/src/content/plans.ts`. The backend is the source of truth for
entitlements and enforcement.

## Principles

1. **The server is the authority.** Every organization-owned action is authorized by the backend.
2. **Tenant isolation by construction.** Organization-owned records carry an organization ID and are queried within
   the verified organization.
3. **Derive volatile facts.** Status values such as overdue are derived rather than stored when possible.
4. **AI output is untrusted.** AI responses are parsed and validated before use and require human approval.
5. **Entitlements are server-side policy.** A lapsed subscription falls back to Starter.
6. **Evidence is private.** Evidence is restricted to private storage and validated before upload.
