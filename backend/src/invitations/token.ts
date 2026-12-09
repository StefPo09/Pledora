import { createHash, randomBytes } from "node:crypto";

/** 256 bits of randomness. Only the SHA-256 hash is ever stored; the raw token is emailed once. */
export function generateInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashInvitationToken(token) };
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
