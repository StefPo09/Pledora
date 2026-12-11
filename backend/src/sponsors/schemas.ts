import { z } from "zod";
import { SORT_FIELDS, SPONSOR_STATUSES } from "./store.js";

/** Trimmed text; empty string means "clear" and becomes null. */
const text = (max: number) =>
  z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const email = z
  .string()
  .trim()
  .max(254)
  .transform((v) => (v === "" ? null : v.toLowerCase()))
  .pipe(z.union([z.null(), z.email()]));

// http(s) only: rejects javascript:/data: URLs that could later be rendered as links.
const website = z
  .string()
  .trim()
  .max(2048)
  .transform((v) => (v === "" ? null : v))
  .pipe(z.union([z.null(), z.url({ protocol: /^https?$/, hostname: z.regexes.domain })]));

const phone = z
  .string()
  .trim()
  .max(40)
  .transform((v) => (v === "" ? null : v))
  .pipe(z.union([z.null(), z.string().regex(/^[0-9+()\-.\s]{3,40}$/, "Invalid phone number")]));

const sponsorShape = {
  companyName: z.string().trim().min(1).max(120),
  industry: text(80).nullable(),
  website: website.nullable(),
  description: text(2000).nullable(),
  email: email.nullable(),
  phone: phone.nullable(),
  address: text(300).nullable(),
  internalNotes: text(5000).nullable(),
  status: z.enum(SPONSOR_STATUSES),
};

export const createSponsorBody = z.strictObject({
  companyName: sponsorShape.companyName,
  industry: sponsorShape.industry.optional(),
  website: sponsorShape.website.optional(),
  description: sponsorShape.description.optional(),
  email: sponsorShape.email.optional(),
  phone: sponsorShape.phone.optional(),
  address: sponsorShape.address.optional(),
  internalNotes: sponsorShape.internalNotes.optional(),
  status: sponsorShape.status.optional(),
});

export const updateSponsorBody = z
  .strictObject(sponsorShape)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update.");

const contactShape = {
  name: z.string().trim().min(1).max(100),
  role: text(80).nullable(),
  email: email.nullable(),
  phone: phone.nullable(),
  isPrimary: z.boolean(),
};

export const createContactBody = z.strictObject({
  name: contactShape.name,
  role: contactShape.role.optional(),
  email: contactShape.email.optional(),
  phone: contactShape.phone.optional(),
  isPrimary: contactShape.isPrimary.optional(),
});

export const updateContactBody = z
  .strictObject(contactShape)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update.");

export const listQuery = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => (v ? v : undefined)),
  status: z.enum(SPONSOR_STATUSES).optional(),
  sort: z.enum(SORT_FIELDS).default("companyName"),
  order: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const sponsorParams = z.object({ orgId: z.uuid(), sponsorId: z.uuid() });
export const contactParams = z.object({ orgId: z.uuid(), sponsorId: z.uuid(), contactId: z.uuid() });
