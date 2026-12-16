import type { MessageKey } from "@/lib/i18n/en";
import { ENROLL_ERROR_KEYS } from "./error-key";

/** Translates every error the enroll button can show, for passing to the client component. */
export function enrollErrors(t: (key: MessageKey) => string): Record<string, string> {
  return Object.fromEntries(ENROLL_ERROR_KEYS.map((k) => [k, t(k)]));
}
