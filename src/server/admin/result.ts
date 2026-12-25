import type { MessageKey } from "@/lib/i18n/en";

export type AdminResult = { ok: true } | { ok: false; error: MessageKey };
/** Create actions also return the new row's id so the page can redirect to it. */
export type AdminCreateResult = { ok: true; id: string } | { ok: false; error: MessageKey };
export type AdminPasswordResult = { ok: true; password: string } | { ok: false; error: MessageKey };
