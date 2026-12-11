import "dotenv/config";
import { buildApp } from "./app.js";
import { createSupabaseVerifier } from "./auth/verifier.js";
import { loadConfig } from "./config.js";
import { ConsoleMailer, DisabledMailer, ResendMailer, type Mailer } from "./email/mailer.js";
import { PrismaInvitationStore } from "./invitations/prisma-store.js";
import { PrismaSponsorStore } from "./sponsors/prisma-store.js";
import { getServerEnv } from "./lib/env.js";
import { createPrismaClient, PrismaOrgStore } from "./orgs/prisma-store.js";

const config = loadConfig();
const env = getServerEnv();

const db = createPrismaClient(env.DATABASE_URL);

// Email: Resend when configured; console in development; otherwise fail visibly (emailSent=false).
const mailer: Mailer =
  env.RESEND_API_KEY && env.EMAIL_FROM
    ? new ResendMailer({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM })
    : config.NODE_ENV === "production"
      ? new DisabledMailer()
      : new ConsoleMailer();
const app = await buildApp(config, {
  verifier: createSupabaseVerifier(env.SUPABASE_URL, env.SUPABASE_JWT_SECRET),
  orgStore: new PrismaOrgStore(db),
  invitationStore: new PrismaInvitationStore(db),
  sponsorStore: new PrismaSponsorStore(db),
  mailer,
});

try {
  await app.listen({ port: config.PORT, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  await db.$disconnect();
  process.exit(1);
}
