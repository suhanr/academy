import bcrypt from "bcryptjs";

// Cost 12 in production; cost 4 under test keeps the suite fast.
const COST = process.env.NODE_ENV === "test" ? 4 : 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

/** True only for a matching password. A malformed hash yields false instead of throwing. */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}
