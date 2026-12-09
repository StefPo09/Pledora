import { describe, expect, it } from "vitest";
import { buildInvitationEmail, escapeHtml } from "../src/email/invitation-email.js";
import { ConsoleMailer, DisabledMailer, ResendMailer } from "../src/email/mailer.js";
import { generateInvitationToken, hashInvitationToken } from "../src/invitations/token.js";
import { getServerEnv } from "../src/lib/env.js";

describe("invitation tokens", () => {
  it("are 256-bit, URL-safe, unique and hash deterministically", () => {
    const a = generateInvitationToken();
    const b = generateInvitationToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).toBe(hashInvitationToken(a.token));
    expect(a.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.tokenHash).not.toContain(a.token);
  });
});

describe("invitation email", () => {
  const base = { to: "x@example.com", inviterEmail: "boss@example.com", role: "MEMBER" as const, acceptUrl: "https://app.example.com/invitations/accept#token=abc", expiresAt: new Date("2026-12-17T00:00:00Z") };
  it("escapes user-controlled values in HTML", () => {
    const m = buildInvitationEmail({ ...base, orgName: `<script>alert("x")</script> & Co's` });
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).toContain("&amp;");
    expect(m.html).toContain("&#39;");
    expect(escapeHtml(`"<>&'`)).toBe("&quot;&lt;&gt;&amp;&#39;");
  });
  it("contains the link and expiry in both text and HTML", () => {
    const m = buildInvitationEmail({ ...base, orgName: "Club" });
    expect(m.text).toContain(base.acceptUrl);
    expect(m.html).toContain(base.acceptUrl);
    expect(m.text).toContain("2026-12-17");
    expect(m.subject).toBe("You're invited to join Club on Pledora");
  });
});

describe("ResendMailer", () => {
  const msg = { to: "a@b.co", subject: "S", text: "T", html: "<p>T</p>" };
  it("posts to Resend with bearer auth and the right payload", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    await new ResendMailer({ apiKey: "re_test", from: "Pledora <noreply@example.com>", fetchImpl }).send(msg);
    expect(seen?.url).toBe("https://api.resend.com/emails");
    expect(seen?.init.method).toBe("POST");
    expect((seen?.init.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    expect(JSON.parse(seen?.init.body as string)).toEqual({ from: "Pledora <noreply@example.com>", to: ["a@b.co"], subject: "S", text: "T", html: "<p>T</p>" });
  });
  it("throws on a non-2xx response without leaking the API key", async () => {
    const fetchImpl = (async () => new Response("bad", { status: 422 })) as unknown as typeof fetch;
    const err = await new ResendMailer({ apiKey: "re_secret", from: "x", fetchImpl }).send(msg).catch((e: Error) => e);
    expect((err as Error).message).toBe("Resend responded with HTTP 422");
    expect((err as Error).message).not.toContain("re_secret");
  });
  it("console mailer prints and disabled mailer fails loudly", async () => {
    const lines: string[] = [];
    await new ConsoleMailer((l) => lines.push(l)).send(msg);
    expect(lines[0]).toContain("to=a@b.co");
    await expect(new DisabledMailer().send()).rejects.toThrow("not configured");
  });
});

describe("env: email configuration", () => {
  const base = { DATABASE_URL: "postgresql://x", SUPABASE_URL: "https://p.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" };
  it("requires EMAIL_FROM when RESEND_API_KEY is set", () => {
    const prev = { ...process.env };
    Object.assign(process.env, base, { RESEND_API_KEY: "re_x" });
    delete process.env.EMAIL_FROM;
    expect(() => getServerEnv()).toThrow("EMAIL_FROM");
    process.env.EMAIL_FROM = "Pledora <noreply@example.com>";
    expect(getServerEnv().EMAIL_FROM).toBe("Pledora <noreply@example.com>");
    process.env = prev;
  });
});
