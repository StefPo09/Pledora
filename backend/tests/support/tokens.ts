import { exportSPKI, generateKeyPair, SignJWT, type CryptoKey } from "jose";

export const ISSUER = "https://proj.supabase.co/auth/v1";

export async function makeKeys() {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  return { publicKey, privateKey };
}

export interface TokenOpts {
  sub?: string;
  email?: string | null;
  role?: string;
  iss?: string;
  aud?: string;
  expiresIn?: string | number;
  alg?: string;
  key: CryptoKey | Uint8Array;
}

export async function sign(o: TokenOpts): Promise<string> {
  const claims: Record<string, unknown> = { role: o.role ?? "authenticated" };
  if (o.email !== null) claims.email = o.email ?? "user@example.com";
  const jwt = new SignJWT(claims)
    .setProtectedHeader({ alg: o.alg ?? "ES256" })
    .setIssuedAt()
    .setIssuer(o.iss ?? ISSUER)
    .setAudience(o.aud ?? "authenticated")
    .setExpirationTime(o.expiresIn ?? "1h");
  if (o.sub !== undefined) jwt.setSubject(o.sub);
  return jwt.sign(o.key);
}

export { exportSPKI };
