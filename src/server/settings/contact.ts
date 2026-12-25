import { cache } from "react";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import { getSetting } from "./service";

/** How people reach the academy, and how they pay until there is an online payment. Any part can be empty. */
export type Contact = { phone: string; email: string; payment: string };

const KEYS = { phone: "contact.phone", email: "contact.email", payment: "payment.note" } as const;

/** Read once per request: the footer and the page above it both show it. */
export const getContact = cache(async (): Promise<Contact> => {
  const [phone, email, payment] = await Promise.all([getSetting(KEYS.phone), getSetting(KEYS.email), getSetting(KEYS.payment)]);
  return { phone, email, payment };
});

/** Students send money to what is written here, so every change leaves a line in the change log. */
export async function saveContact(contact: Contact, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    for (const part of ["phone", "email", "payment"] as const) {
      const key = KEYS[part];
      const value = contact[part].trim();
      if (value) await tx.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
      else await tx.siteSetting.deleteMany({ where: { key } });
    }
    await recordAudit({ actorId, action: "settings.contact", entityType: "SiteSetting", entityId: "contact" }, tx);
  });
}
