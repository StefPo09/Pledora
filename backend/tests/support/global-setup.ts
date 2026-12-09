import { readFileSync } from "node:fs";
import pg from "pg";

/** Applies the test schema ONCE before any test file runs (only when TEST_DATABASE_URL is set). */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  } finally {
    await client.end();
  }
}
