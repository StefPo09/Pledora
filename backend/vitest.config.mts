import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Creates the test schema once (when TEST_DATABASE_URL is set) so parallel files don't race on DROP/CREATE.
    globalSetup: ["tests/support/global-setup.ts"],
  },
});
