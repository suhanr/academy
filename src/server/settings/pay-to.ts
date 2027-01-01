import { cache } from "react";
import { db } from "@/lib/db";
import { recordAudit } from "@/server/audit";
import type { PayMethod } from "@/server/classes/admission";
import { getSetting } from "./service";

/** The numbers students send the fee to. An empty one is not offered. */
export const getPayTo = cache(async (): Promise<Record<PayMethod, string>> => {
  const [bkash, nagad] = await Promise.all([getSetting("payment.bkash"), getSetting("payment.nagad")]);
  return { bkash, nagad };
});

export async function savePayTo(numbers: Record<PayMethod, string>, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    for (const method of ["bkash", "nagad"] as const) {
      const key = `payment.${method}`;
      const value = numbers[method];
      if (value) await tx.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
      else await tx.siteSetting.deleteMany({ where: { key } });
    }
    await recordAudit({ actorId, action: "settings.payment", entityType: "SiteSetting", entityId: "payment" }, tx);
  });
}
