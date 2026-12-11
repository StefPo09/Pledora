import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * Exercises the real session verification path (supabase-js getClaims against a JWKS endpoint) with a local
 * fake Supabase, so we know forged/expired cookies are rejected and only a properly signed session passes.
 */
const SUB = "11111111-1111-4111-8111-111111111111";
let server: Server;
let origin: string;
let good: { publicKey: CryptoKey; privateKey: CryptoKey };
let evil: { publicKey: CryptoKey; privateKey: CryptoKey };
const saved = { ...process.env };

async function token(key: CryptoKey, expiresInSeconds: number) {
  return new SignJWT({ role: "authenticated", email: "t@example.com", session_id: SUB })
    .setProtectedHeader({ alg: "ES256", kid: "k1", typ: "JWT" })
    .setSubject(SUB)
    .setIssuer(`${origin}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(key);
}

function cookieFor(access: string): string {
  const session = {
    access_token: access, refresh_token: "r", token_type: "bearer", expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: SUB, aud: "authenticated", role: "authenticated", email: "t@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
  };
  return `sb-localhost-auth-token=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
}

beforeAll(async () => {
  good = await generateKeyPair("ES256");
  evil = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(good.publicKey)), kid: "k1", alg: "ES256", use: "sig" };
  server = createServer((req, res) => {
    if (req.url === "/auth/v1/.well-known/jwks.json") {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ keys: [jwk] }));
    } else {
      res.statusCode = 404;
      res.end("{}");
    }
  });
  await new Promise<void>((r) => server.listen(0, "localhost", r));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:4000";
});
afterAll(async () => {
  process.env = saved;
  await new Promise((r) => server.close(r));
});

async function run(path: string, cookie?: string) {
  const req = new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);
  const res = await updateSession(req);
  return { status: res.status, location: res.headers.get("location") };
}

describe("proxy session verification (real getClaims against a fake JWKS)", () => {
  it("redirects signed-out users away from the app, keeping the destination", async () => {
    expect(await run("/dashboard")).toEqual({ status: 307, location: "http://localhost:3000/login?next=%2Fdashboard" });
    expect((await run("/dashboard/new")).location).toBe("http://localhost:3000/login?next=%2Fdashboard%2Fnew");
  });

  it("lets a properly signed session into the app and off the guest pages", async () => {
    const cookie = cookieFor(await token(good.privateKey, 3600));
    expect((await run("/dashboard", cookie)).status).toBe(200);
    expect(await run("/login", cookie)).toEqual({ status: 307, location: "http://localhost:3000/dashboard" });
    expect((await run("/register", cookie)).location).toBe("http://localhost:3000/dashboard");
  });

  it("rejects a token signed by a different key (forged session)", async () => {
    const cookie = cookieFor(await token(evil.privateKey, 3600));
    expect((await run("/dashboard", cookie)).status).toBe(307);
    expect((await run("/login", cookie)).status).toBe(200); // treated as signed out
  });

  it("rejects expired and garbage tokens", async () => {
    expect((await run("/dashboard", cookieFor(await token(good.privateKey, -60)))).status).toBe(307);
    expect((await run("/dashboard", cookieFor("not.a.jwt"))).status).toBe(307);
  });
});
