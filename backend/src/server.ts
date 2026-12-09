import { buildApp } from "./app.js";
import { createSupabaseVerifier } from "./auth/verifier.js";
import { loadConfig } from "./config.js";
import { getServerEnv } from "./lib/env.js";
import { createPrismaClient, PrismaOrgStore } from "./orgs/prisma-store.js";

const config = loadConfig();
const env = getServerEnv();

const db = createPrismaClient(env.DATABASE_URL);
const app = await buildApp(config, {
  verifier: createSupabaseVerifier(env.SUPABASE_URL, env.SUPABASE_JWT_SECRET),
  orgStore: new PrismaOrgStore(db),
});

try {
  await app.listen({ port: config.PORT, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  await db.$disconnect();
  process.exit(1);
}
