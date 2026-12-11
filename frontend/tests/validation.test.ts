import { describe, expect, it } from "vitest";
import { fieldErrors, forgotSchema, contactFormSchema, inviteSchema, loginSchema, sponsorFormSchema, orgSettingsSchema, organizationNameSchema, registerSchema, resetSchema } from "@/lib/validation";

describe("auth validation", () => {
  it("normalizes email and accepts a valid registration", () => {
    const r = registerSchema.safeParse({ email: "  Ana@Example.COM ", password: "longenough1", confirm: "longenough1" });
    expect(r.success && r.data.email).toBe("ana@example.com");
  });
  it("rejects short, long and mismatched passwords", () => {
    expect(registerSchema.safeParse({ email: "a@b.co", password: "short", confirm: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "a@b.co", password: "x".repeat(129), confirm: "x".repeat(129) }).success).toBe(false);
    const mismatch = registerSchema.safeParse({ email: "a@b.co", password: "longenough1", confirm: "different12" });
    expect(!mismatch.success && fieldErrors(mismatch.error)).toEqual({ confirm: "Passwords do not match." });
    expect(resetSchema.safeParse({ password: "longenough1", confirm: "nope" }).success).toBe(false);
  });
  it("rejects invalid emails", () => {
    for (const bad of ["", "nope", "a@", "@b.co", "a b@c.co"]) {
      expect(forgotSchema.safeParse({ email: bad }).success, bad).toBe(false);
    }
  });
  it("login only requires a non-empty password (policy is enforced at sign-up)", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
  it("organization names are trimmed and bounded", () => {
    const ok = organizationNameSchema.safeParse({ name: "  Club Alpha  " });
    expect(ok.success && ok.data.name).toBe("Club Alpha");
    expect(organizationNameSchema.safeParse({ name: "a" }).success).toBe(false);
    expect(organizationNameSchema.safeParse({ name: "a".repeat(101) }).success).toBe(false);
  });
  it("fieldErrors reports every invalid field once, with the first message", () => {
    const r = registerSchema.safeParse({ email: "bad", password: "x", confirm: "y" });
    const errs = !r.success ? fieldErrors(r.error) : {};
    // The mismatch is reported alongside the other problems so the user can fix everything at once.
    expect(Object.keys(errs).sort()).toEqual(["confirm", "email", "password"]);
    expect(errs.password).toBe("Use at least 8 characters.");
  });
});

describe("invite and settings validation", () => {
  it("normalizes invite emails and refuses OWNER", () => {
    const ok = inviteSchema.safeParse({ email: " New@Example.com ", role: "ADMIN" });
    expect(ok.success && ok.data).toEqual({ email: "new@example.com", role: "ADMIN" });
    expect(inviteSchema.safeParse({ email: "a@b.co", role: "OWNER" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "a@b.co", role: "" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "nope", role: "MEMBER" }).success).toBe(false);
  });
  it("turns empty optional settings into null and trims text", () => {
    const r = orgSettingsSchema.safeParse({ name: "  Club  ", description: "   ", website: "" });
    expect(r.success && r.data).toEqual({ name: "Club", description: null, website: null });
  });
  it("accepts https websites and rejects dangerous or malformed ones", () => {
    expect(orgSettingsSchema.safeParse({ name: "Club", description: "", website: "https://club.example/about" }).success).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "ftp://club.example", "club.example", "http://", "not a url"]) {
      expect(orgSettingsSchema.safeParse({ name: "Club", description: "", website: bad }).success, bad).toBe(false);
    }
  });
  it("bounds name and description length", () => {
    expect(orgSettingsSchema.safeParse({ name: "a", description: "", website: "" }).success).toBe(false);
    expect(orgSettingsSchema.safeParse({ name: "Club", description: "x".repeat(1001), website: "" }).success).toBe(false);
  });
});

describe("sponsor and contact forms", () => {
  const base = { companyName: "  Acme SRL ", status: "ACTIVE", industry: "", website: "", email: "", phone: "", address: "", description: "", internalNotes: "" };
  it("turns empty optional fields into null and normalizes values", () => {
    const r = sponsorFormSchema.safeParse({ ...base, email: " Info@Acme.EXAMPLE ", website: "https://acme.example", phone: "+40 (700) 000-000" });
    expect(r.success && r.data).toEqual({
      companyName: "Acme SRL", status: "ACTIVE", industry: null, website: "https://acme.example", email: "info@acme.example",
      phone: "+40 (700) 000-000", address: null, description: null, internalNotes: null,
    });
  });
  it("rejects missing names, bad statuses, unsafe websites, bad emails and phones", () => {
    for (const bad of [{ companyName: "  " }, { status: "VIP" }, { website: "javascript:alert(1)" }, { website: "acme.example" }, { email: "nope" }, { phone: "call me" }, { companyName: "x".repeat(121) }, { internalNotes: "x".repeat(5001) }]) {
      expect(sponsorFormSchema.safeParse({ ...base, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it("validates contacts", () => {
    const ok = contactFormSchema.safeParse({ name: " Maria ", role: "", email: "M@X.co", phone: "", isPrimary: true });
    expect(ok.success && ok.data).toEqual({ name: "Maria", role: null, email: "m@x.co", phone: null, isPrimary: true });
    expect(contactFormSchema.safeParse({ name: "", role: "", email: "", phone: "", isPrimary: false }).success).toBe(false);
    expect(contactFormSchema.safeParse({ name: "A", role: "", email: "bad", phone: "", isPrimary: false }).success).toBe(false);
  });
});
