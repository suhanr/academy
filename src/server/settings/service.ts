import { db } from "@/lib/db";

/** Keys of the owner-editable settings. */
export const SETTING_KEYS = ["hero.video", "hero.image", "home.featuredCourse", "contact.phone", "contact.email", "payment.note", "payment.bkash", "payment.nagad", "payment.rocket", "payment.bank", "site.mode"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export async function getSetting(key: SettingKey): Promise<string> {
  const row = await db.siteSetting.findUnique({ where: { key } });
  return row?.value ?? "";
}

export async function setSetting(key: SettingKey, value: string): Promise<void> {
  const trimmed = value.trim();
  if (!trimmed) {
    await db.siteSetting.deleteMany({ where: { key } });
    return;
  }
  await db.siteSetting.upsert({ where: { key }, update: { value: trimmed }, create: { key, value: trimmed } });
}
