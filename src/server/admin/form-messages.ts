import type { MessageKey } from "@/lib/i18n/en";
import { ADMIN_ERROR_KEYS } from "./error-key";

/** Translates every error an admin form or button can show, for passing to client components. */
export function adminErrors(t: (key: MessageKey) => string): Record<string, string> {
  return Object.fromEntries(ADMIN_ERROR_KEYS.map((k) => [k, t(k)]));
}
