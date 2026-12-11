# Pledora

Pledora helps organizations prove they delivered what they promised.

## Stack

- **Frontend** (`frontend/`): Next.js 16, React 19, TypeScript, and Tailwind CSS 4.
- **Backend** (`backend/`): Fastify 5 API, TypeScript, Prisma 7, PostgreSQL, Zod, and Vitest.

The two folders are independent npm packages with their own dependencies and lockfiles.

## Getting started

```bash
# Backend
cd backend
npm install
cp .env.example .env
npm run dev

# Frontend
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

| Where | Command | Purpose |
| --- | --- | --- |
| both | `npm run lint` | ESLint |
| both | `npm run typecheck` | TypeScript check |
| both | `npm run build` | Production build |
| `backend/` | `npm test` | Unit and HTTP tests. Set `TEST_DATABASE_URL` to run the real-Postgres integration tests; the test setup drops and recreates the schema in that database. |
| `backend/` | `npm run db:migrate` | Create/apply a development migration |
| `backend/` | `npm run db:deploy` | Apply migrations in production |

## Project status

- Backend auth uses Supabase JWT verification, tenant membership checks, organization/member APIs, audit logging,
  and rate limits. It is not yet verified against a live Supabase project.
- Organization invitations use hashed single-use tokens, plan limits, an accept flow, and a Resend email client.
  Real email delivery still needs verification with a configured sender/domain.
- Frontend sign-up/login, password reset, protected dashboard, member management, and organization settings are implemented.
- Sponsor CRM (contacts, search, filters, activity history) is implemented for owners and administrators.
- Light/dark/system themes and draft Privacy Policy and Terms pages are included. Fill in operator details and obtain
  legal review before publishing; `cd frontend && npm run check:legal` reports missing details.
- Agreements, projects, deliverables, evidence storage, and PDF reports remain planned.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [API](docs/API.md)
- [Data inventory](docs/DATA_INVENTORY.md)
- [Legal documents](docs/LEGAL.md)
- [Contributing](CONTRIBUTING.md)