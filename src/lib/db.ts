import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// Cache on globalThis so Next dev hot-reload does not open a new pool per reload.
const globalForDb = globalThis as unknown as { __academyDb?: PrismaClient };

export const db: PrismaClient = globalForDb.__academyDb ?? createClient();

if (process.env.NODE_ENV !== "production") globalForDb.__academyDb = db;
