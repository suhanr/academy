import "dotenv/config";
import { db } from "@/lib/db";
import { createAdminUser } from "@/server/auth/admin-user";
import { AuthError } from "@/server/auth/errors";

const USAGE = 'Usage: npm run create-admin -- "<name>" <email> <password>';

const MESSAGES: Record<AuthError["code"], string> = {
  INVALID_INPUT: "The name or email is not valid.",
  WEAK_PASSWORD: "The password must be at least 8 characters (and at most 72 bytes).",
  EMAIL_TAKEN: "That email is already registered.",
  INVALID_TOKEN: "Unexpected token error.",
  INVALID_CREDENTIALS: "Unexpected credentials error.",
  EMAIL_NOT_VERIFIED: "Unexpected verification error.",
  RATE_LIMITED: "Unexpected rate limit error.",
};

async function main(): Promise<number> {
  const [name, email, password, ...extra] = process.argv.slice(2);
  if (!name || !email || !password || extra.length > 0) {
    console.error(USAGE);
    return 2;
  }
  try {
    const user = await createAdminUser({ name, email, password });
    console.log(`Admin ready: ${user.email} (${user.name}). You can log in with the password you supplied.`);
    return 0;
  } catch (e) {
    // Never print the password, the stack or raw driver errors.
    if (e instanceof AuthError) console.error(`Failed: ${MESSAGES[e.code]}`);
    else console.error(`Failed: ${e instanceof Error ? e.message.split("\n")[0] : "unknown error"}`);
    return 1;
  } finally {
    await db.$disconnect();
  }
}

process.exitCode = await main();
