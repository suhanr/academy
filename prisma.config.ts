import "dotenv/config";
import { defineConfig } from "prisma/config";

// dotenv/config does not override variables that are already set, so CI,
// Azure and the vitest global setup (which points DATABASE_URL at the test
// database) take precedence over the local .env file.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
