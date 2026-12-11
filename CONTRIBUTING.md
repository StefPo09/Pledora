# Contributing

- Branch from `main`; open small, focused pull requests.
- Use conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`.
- Before pushing run `npm run lint && npm run typecheck && npm test && npm run build` in both `frontend/` and `backend/`.
  Backend integration tests need a throwaway Postgres: `TEST_DATABASE_URL=... npm test` (it drops and recreates the schema).
- Never commit secrets or `.env*` files (except `.env.example`).
- Authorization and tenant scoping are mandatory for every new query or action.

## Privacy and legal documents

Changes that store personal data, add a third-party service, or use browser storage must update
`docs/DATA_INVENTORY.md`, `frontend/src/content/legal.ts`, and the Privacy Policy / Terms. The legal-sync test checks that
the disclosures remain aligned with the code. See `docs/LEGAL.md`.

Use the theme tokens in `frontend/src/app/globals.css` instead of Tailwind's `dark:` variant.

## Applying patches

```bash
git am path/to/*.patch
git am --abort
```
