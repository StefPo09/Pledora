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
| `backend/` | `npm test` | Unit and HTTP tests |
| `backend/` | `npm run db:migrate` | Create/apply a development migration |
| `backend/` | `npm run db:deploy` | Apply migrations in production |