import { randomBytes } from "node:crypto";

/** URL-safe slug from a display name, with a random suffix so it is unique without a lookup. */
export function makeSlug(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return `${base || "org"}-${randomBytes(3).toString("hex")}`;
}
