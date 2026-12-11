import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));
// Supabase enforces the project's own password policy too; this is the client-side minimum.
const password = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use at most 128 characters.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const registerSchema = z
  .object({ email, password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });

export const organizationNameSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(100, "Use at most 100 characters."),
});

export const inviteSchema = z.object({
  email,
  role: z.enum(["ADMIN", "MEMBER"], { error: "Choose a role." }),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((v) => (v === "" ? null : v));

export const orgSettingsSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(100, "Use at most 100 characters."),
  description: optionalText(1000),
  // http(s) only, matching the backend; empty clears the field.
  website: z
    .string()
    .trim()
    .max(2048, "That address is too long.")
    .transform((v) => (v === "" ? null : v))
    .pipe(z.union([z.null(), z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: "Enter a full web address starting with https://" })])),
});

const optionalEmail = z
  .string()
  .trim()
  .max(254, "That email is too long.")
  .transform((v) => (v === "" ? null : v.toLowerCase()))
  .pipe(z.union([z.null(), z.email("Enter a valid email address.")]));

const optionalPhone = z
  .string()
  .trim()
  .max(40, "Use at most 40 characters.")
  .transform((v) => (v === "" ? null : v))
  .pipe(z.union([z.null(), z.string().regex(/^[0-9+()\-.\s]{3,40}$/, "Use digits, spaces and + ( ) - . only.")]));

const optionalWebsite = z
  .string()
  .trim()
  .max(2048, "That address is too long.")
  .transform((v) => (v === "" ? null : v))
  .pipe(z.union([z.null(), z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: "Enter a full web address starting with https://" })]));

export const SPONSOR_STATUSES = ["PROSPECT", "ACTIVE", "PAUSED", "FORMER"] as const;

export const sponsorFormSchema = z.object({
  companyName: z.string().trim().min(1, "Enter the company name.").max(120, "Use at most 120 characters."),
  status: z.enum(SPONSOR_STATUSES, { error: "Choose a status." }),
  industry: optionalText(80),
  website: optionalWebsite,
  email: optionalEmail,
  phone: optionalPhone,
  address: optionalText(300),
  description: optionalText(2000),
  internalNotes: optionalText(5000),
});

export const contactFormSchema = z.object({
  name: z.string().trim().min(1, "Enter the contact's name.").max(100, "Use at most 100 characters."),
  role: optionalText(80),
  email: optionalEmail,
  phone: optionalPhone,
  isPrimary: z.boolean(),
});

export type FieldErrors = Record<string, string>;

/** Flattens a ZodError to { field: firstMessage } for inline display. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
