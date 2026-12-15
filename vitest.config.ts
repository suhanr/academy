import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// Tests run against the dedicated test database (see .env.test, gitignored).
config({ path: ".env.test", quiet: true });

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    // Tests share one PostgreSQL database, so files must not run concurrently.
    fileParallelism: false,
  },
});
