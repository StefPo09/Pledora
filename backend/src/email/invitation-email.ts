import type { EmailMessage } from "./mailer.js";

export function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const ROLE_LABEL = { ADMIN: "an administrator", MEMBER: "a member" } as const;

export function buildInvitationEmail(i: {
  to: string;
  orgName: string;
  inviterEmail: string;
  role: "ADMIN" | "MEMBER";
  acceptUrl: string;
  expiresAt: Date;
}): EmailMessage {
  const expires = i.expiresAt.toISOString().slice(0, 10);
  const subject = `You're invited to join ${i.orgName} on Pledora`;
  const line = `${i.inviterEmail} invited you to join ${i.orgName} as ${ROLE_LABEL[i.role]}.`;
  const text = `${line}\n\nAccept the invitation: ${i.acceptUrl}\n\nThis link expires on ${expires}. If you weren't expecting this, you can ignore this email.`;
  // Every interpolated value is HTML-escaped (names are user-controlled).
  const html = `<p>${escapeHtml(line)}</p><p><a href="${escapeHtml(i.acceptUrl)}">Accept the invitation</a></p><p>This link expires on ${expires}. If you weren't expecting this, you can ignore this email.</p>`;
  return { to: i.to, subject, text, html };
}
