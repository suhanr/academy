import { AUTH_FORM_ERROR_KEYS } from "./error-key";
import type { MessageKey } from "@/lib/i18n/en";

/** Translates every error an auth form can show, for passing down to the client form. */
export function authFormErrors(t: (key: MessageKey) => string): Record<string, string> {
  return Object.fromEntries(AUTH_FORM_ERROR_KEYS.map((k) => [k, t(k)]));
}
