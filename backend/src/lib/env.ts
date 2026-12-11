import { z } from "zod";

const serverSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    DIRECT_URL: z.string().optional(),
    SUPABASE_URL: z.url(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    // Only for legacy projects that still sign access tokens with a shared HS256 secret.
    SUPABASE_JWT_SECRET: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
  })
  .refine((value) => !value.RESEND_API_KEY || Boolean(value.EMAIL_FROM), {
    path: ["EMAIL_FROM"],
    message: "required with RESEND_API_KEY",
  });

export function getServerEnv() {
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid server environment: missing or invalid ${missing.join(", ")}`);
  }
  return parsed.data;
}
