# Contributing

- Branch from `main`; open small, focused pull requests.
- Use conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`.
- Before pushing run `npm run lint && npm run typecheck && npm run build` in both `frontend/` and `backend/`, and `npm test` in `backend/`.
- Never commit secrets or `.env*` files (except `.env.example`).
- Authorization and tenant scoping are mandatory for every new query or action.

## Applying patches

```bash
git am path/to/*.patch
git am --abort
```
