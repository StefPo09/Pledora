import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { createTokenVerifier } from "../src/auth/verifier.js";
import { UnauthorizedError } from "../src/errors.js";
import { exportSPKI, ISSUER, makeKeys, sign } from "./support/tokens.js";

let keys: Awaited<ReturnType<typeof makeKeys>>;
let other: Awaited<ReturnType<typeof makeKeys>>;
beforeAll(async () => {
  keys = await makeKeys();
  other = await makeKeys();
});

const verifier = () => createTokenVerifier({ issuer: ISSUER, key: keys.publicKey });

describe("token verification", () => {
  it("accepts a valid token and returns the user", async () => {
    const sub = randomUUID();
    const token = await sign({ sub, email: "Ana@Example.com", key: keys.privateKey });
    expect(await verifier().verify(token)).toEqual({ userId: sub, email: "ana@example.com" });
  });

  const rejects: [string, () => Promise<string>][] = [
    ["expired", () => sign({ sub: randomUUID(), key: keys.privateKey, expiresIn: -60 })],
    ["wrong signature", () => sign({ sub: randomUUID(), key: other.privateKey })],
    ["wrong issuer", () => sign({ sub: randomUUID(), key: keys.privateKey, iss: "https://evil.example/auth/v1" })],
    ["wrong audience", () => sign({ sub: randomUUID(), key: keys.privateKey, aud: "other" })],
    ["anon role", () => sign({ sub: randomUUID(), key: keys.privateKey, role: "anon" })],
    ["missing subject", () => sign({ key: keys.privateKey })],
    ["non-uuid subject", () => sign({ sub: "admin", key: keys.privateKey })],
    ["missing email", () => sign({ sub: randomUUID(), email: null, key: keys.privateKey })],
    ["garbage", async () => "not.a.jwt"],
    ["empty", async () => ""],
  ];
  it.each(rejects)("rejects %s", async (_name, make) => {
    await expect(verifier().verify(await make())).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects alg=none", async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const token = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: randomUUID(), email: "a@b.co", role: "authenticated", iss: ISSUER, aud: "authenticated", exp: 9999999999 })}.`;
    await expect(verifier().verify(token)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects HS256 token signed with the public key (algorithm confusion)", async () => {
    const spki = await exportSPKI(keys.publicKey);
    const forged = await sign({ sub: randomUUID(), alg: "HS256", key: new TextEncoder().encode(spki) });
    await expect(verifier().verify(forged)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("accepts HS256 only when a legacy secret is explicitly configured", async () => {
    const secret = "a-long-legacy-shared-secret-value-123456";
    const sub = randomUUID();
    const token = await sign({ sub, alg: "HS256", key: new TextEncoder().encode(secret) });
    const legacy = createTokenVerifier({ issuer: ISSUER, key: keys.publicKey, hs256Secret: secret });
    expect((await legacy.verify(token)).userId).toBe(sub);
    await expect(verifier().verify(token)).rejects.toBeInstanceOf(UnauthorizedError);
    const wrong = await sign({ sub, alg: "HS256", key: new TextEncoder().encode("different-secret-different-secret-12") });
    await expect(legacy.verify(wrong)).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
