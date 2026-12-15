import { createHash, randomBytes } from "node:crypto";

/** Cryptographically random, URL-safe (base64url) token. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Hex SHA-256 digest; used to store session/verification tokens at rest. */
export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}
