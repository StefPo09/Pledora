import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // Component tests opt in to jsdom with a `// @vitest-environment jsdom` docblock; everything else runs in node.
  test: { environment: "node", include: ["tests/**/*.test.{ts,tsx}"] },
});
