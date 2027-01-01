import type { MessageKey } from "@/lib/i18n/en";
import { authFormErrors } from "@/server/auth/form-messages";
import { CLASS_KEYS } from "./errors";

const KEYS: MessageKey[] = [...Object.values(CLASS_KEYS), "class.error.form", "class.error.pickSlot", "class.error.phone", "class.error.coupon", "error.generic"];

/** Everything admission and payment can answer, translated for the client form. */
export const classFormErrors = (t: (key: MessageKey) => string): Record<string, string> => ({ ...authFormErrors(t), ...Object.fromEntries(KEYS.map((k) => [k, t(k)])) });
