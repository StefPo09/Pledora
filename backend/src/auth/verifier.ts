import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type CryptoKey,
  type JWTVerifyGetKey,
} from "jose";
import { z } from "zod";
import { UnauthorizedError } from "../errors.js";

export interface AuthUser {
  userId: string;
  email: string;
}

export interface TokenVerifier {
  verify(token: string): Promise<AuthUser>;
}

type Key = JWTVerifyGetKey | CryptoKey | Uint8Array;

export interface VerifierOptions {
  issuer: string;
  /** Verification key (or JWKS resolver) for asymmetric tokens. */
  key: Key;
  /** Asymmetric algorithms only. Never include "none" or HS* here (algorithm-confusion defence). */
  algorithms?: string[];
  audience?: string;
  /** Optional legacy shared secret for projects still signing with HS256. */
  hs256Secret?: string;
}

const claimsSchema = z.object({
  sub: z.uuid(),
  email: z.email(),
  role: z.literal("authenticated"),
});

export function createTokenVerifier(opts: VerifierOptions): TokenVerifier {
  const audience = opts.audience ?? "authenticated";
  const asymmetric = opts.algorithms ?? ["ES256", "RS256", "EdDSA"];
  const secret = opts.hs256Secret ? new TextEncoder().encode(opts.hs256Secret) : null;

  async function check(token: string) {
    const { alg } = decodeProtectedHeader(token);
    if (alg === "HS256") {
      // Only honoured when a secret was explicitly configured; otherwise rejected below.
      if (!secret) throw new Error("HS256 not enabled");
      return jwtVerify(token, secret, { issuer: opts.issuer, audience, algorithms: ["HS256"] });
    }
    const options = { issuer: opts.issuer, audience, algorithms: asymmetric };
    return typeof opts.key === "function"
      ? jwtVerify(token, opts.key, options)
      : jwtVerify(token, opts.key, options);
  }

  return {
    async verify(token) {
      try {
        const { payload } = await check(token);
        const claims = claimsSchema.parse(payload);
        return { userId: claims.sub, email: claims.email.toLowerCase() };
      } catch {
        // Deliberately uniform: never reveal why a token was rejected.
        throw new UnauthorizedError("Invalid or expired token");
      }
    },
  };
}

/** Verifier for a Supabase project: keys come from the project's JWKS endpoint. */
export function createSupabaseVerifier(supabaseUrl: string, hs256Secret?: string): TokenVerifier {
  const base = supabaseUrl.replace(/\/+$/, "");
  return createTokenVerifier({
    issuer: `${base}/auth/v1`,
    key: createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)),
    ...(hs256Secret ? { hs256Secret } : {}),
  });
}
