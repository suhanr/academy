import { cookies } from "next/headers";
import { bn } from "./bn";
import { en, type MessageKey } from "./en";

export type Lang = "bn" | "en";
export type { MessageKey };

export const LANG_COOKIE = "academy_lang";
export const DEFAULT_LANG: Lang = "bn";

const dictionaries: Record<Lang, Record<MessageKey, string>> = { bn, en };

export function isLang(value: unknown): value is Lang {
  return value === "bn" || value === "en";
}

export function getT(lang: Lang): (key: MessageKey) => string {
  const dict = dictionaries[lang];
  return (key) => dict[key];
}

/** Reads the language cookie; anything missing or invalid falls back to Bangla. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
}
