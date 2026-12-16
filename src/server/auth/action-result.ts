import type { MessageKey } from "@/lib/i18n/en";

export type ActionResult = { ok: true } | { ok: false; error: MessageKey };
