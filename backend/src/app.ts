import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.js";

export async function buildApp(config: Pick<AppConfig, "FRONTEND_URL" | "NODE_ENV">): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.NODE_ENV === "test" ? false : { redact: ["req.headers.authorization", "req.headers.cookie"] },
    // Reject oversized bodies early. File uploads will use a dedicated, separately limited route.
    bodyLimit: 1_048_576,
  });

  await app.register(helmet);
  // Only the configured frontend origin may call the API from a browser.
  await app.register(cors, {
    origin: [new URL(config.FRONTEND_URL).origin],
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });

  app.get("/health", async () => ({ status: "ok" }));

  return app;
}
