import { execFileSync } from "node:child_process";
import { assertTestDatabase } from "./helpers/db";

// Runs once before the suite: refuse non-test databases, then bring the test
// database schema up to date. DATABASE_URL was loaded from .env.test by
// vitest.config.ts (and prisma.config.ts will not override it).
export default function setup(): void {
  assertTestDatabase(process.env.DATABASE_URL);
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "pipe",
    env: process.env,
  });
}
