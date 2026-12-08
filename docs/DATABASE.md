# Database

PostgreSQL is accessed through Prisma 7. Generated client output is `backend/src/generated/prisma`.

No migration has been generated or applied. Run `npm run db:migrate` inside `backend/` against a real database
before deploying.

## Integration tests

`backend/tests/support/schema.sql` is a hand-written, test-only subset of the schema (including invitations), not a migration. It is
applied when `TEST_DATABASE_URL` is set:

```bash
TEST_DATABASE_URL=postgresql://user:password@localhost:5432/pledora_test npm test
```

**Warning:** the test setup drops and recreates the `public` schema in that database. Use a disposable test
database only. `schema.prisma` is authoritative if it differs from this subset.
