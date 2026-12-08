import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { MemoryOrgStore } from "./support/memory-store.js";

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp(
    { FRONTEND_URL: "https://app.example.com", NODE_ENV: "test" },
    { verifier: { verify: async () => { throw new Error("unused"); } }, orgStore: new MemoryOrgStore() },
  );
});
afterAll(async () => {
  await app.close();
});

describe("GET /health", () => {
  it("returns ok and sets security headers", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
  it("returns 404 for unknown routes", async () => {
    expect((await app.inject({ method: "GET", url: "/nope" })).statusCode).toBe(404);
  });
});

describe("CORS", () => {
  it("allows the configured frontend origin", async () => {
    const res = await app.inject({ method: "GET", url: "/health", headers: { origin: "https://app.example.com" } });
    expect(res.headers["access-control-allow-origin"]).toBe("https://app.example.com");
  });
  it("does not allow other origins", async () => {
    const res = await app.inject({ method: "GET", url: "/health", headers: { origin: "https://evil.example" } });
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("loadConfig", () => {
  it("applies defaults and validates values", () => {
    expect(loadConfig({}).PORT).toBe(4000);
    expect(() => loadConfig({ PORT: "99999" })).toThrow();
    expect(() => loadConfig({ FRONTEND_URL: "not a url" })).toThrow();
  });
});
