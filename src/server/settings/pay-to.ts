import { cache } from "react";
import { db } from "@/lib/db";
import { PAY_METHODS, type PayMethod } from "@/lib/pay";
import { recordAudit } from "@/server/audit";
import { getSetting } from "./service";

/** Where students send the fee: the wallet numbers and the bank details. An empty one is not offered. */
export const getPayTo = cache(async (): Promise<Record<PayMethod, string>> => {
  const values = await Promise.all(PAY_METHODS.map(async (m) => [m, await getSetting(`payment.${m}`)] as const));
  return Object.fromEntries(values) as Record<PayMethod, string>;
});

export async function savePayTo(payTo: Record<PayMethod, string>, actorId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    for (const method of PAY_METHODS) {
      const key = `payment.${method}`;
      const value = payTo[method];
      if (value) await tx.siteSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
      else await tx.siteSetting.deleteMany({ where: { key } });
    }
    await recordAudit({ actorId, action: "settings.payment", entityType: "SiteSetting", entityId: "payment" }, tx);
  });
}
