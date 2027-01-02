"use server";

// What visitors and students of the live site do themselves. Every export is a public HTTP endpoint:
// export ONLY async functions; the acting person comes from the session, never from the form.

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import type { PayMethod } from "@/lib/pay";
import { normalizePhone } from "@/lib/phone";
import type { ActionResult } from "@/server/auth/action-result";
import { getClientIp } from "@/server/auth/client-ip";
import { readDeviceToken, setSignInCookies } from "@/server/auth/cookies";
import { authErrorKey } from "@/server/auth/error-key";
import { AuthError } from "@/server/auth/errors";
import { getCurrentUser, requireUser } from "@/server/auth/guards";
import { registerUser } from "@/server/auth/service";
import { logUnexpected } from "@/server/log";
import { OrderError } from "@/server/payments/errors";
import { placeOrder, submitPayment } from "./admission";
import { CLASS_KEYS, ClassError } from "./errors";
import { mailAdmitted, mailPaymentToCheck } from "./notify";

function fail(action: string, e: unknown): { ok: false; error: Extract<ActionResult, { ok: false }>["error"] } {
  if (e instanceof ClassError) return { ok: false, error: e.code === "INVALID_INPUT" ? "class.error.form" : CLASS_KEYS[e.code] };
  if (e instanceof AuthError) return { ok: false, error: authErrorKey(e) };
  if (e instanceof OrderError && e.code.startsWith("COUPON")) return { ok: false, error: "class.error.coupon" };
  logUnexpected(action, e);
  return { ok: false, error: "error.generic" };
}

const text = (form: FormData, name: string): string => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};
const slotField = z.string().min(1).max(64);
const details = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().max(254),
  password: z.string().max(1024),
  occupation: z.string().trim().max(100),
  district: z.string().trim().max(60),
});

/**
 * Admission: a slot and, for somebody new, an account that is open at once. Whoever is signed in
 * already only picks the slot. Ends in the portal, where the payment is waiting.
 */
export async function admitAction(form: FormData): Promise<ActionResult> {
  const slot = slotField.safeParse(text(form, "slot"));
  if (!slot.success) return { ok: false, error: "class.error.pickSlot" };
  const phone = normalizePhone(text(form, "phone"));
  try {
    const user = await getCurrentUser();
    let userId = user?.id;
    if (user) {
      const known = (await db.user.findUnique({ where: { id: user.id }, select: { phone: true } }))?.phone;
      if (!phone && !known) return { ok: false, error: "class.error.phone" };
      if (phone) await db.user.update({ where: { id: user.id }, data: { phone } });
    } else {
      if (!phone) return { ok: false, error: "class.error.phone" };
      const d = details.safeParse(Object.fromEntries(["name", "email", "password", "occupation", "district"].map((k) => [k, text(form, k)])));
      if (!d.success) return { ok: false, error: "auth.invalidInput" };
      // A full or closed slot is said before an account exists, not after.
      const open = await db.batch.findFirst({ where: { id: slot.data, open: true, course: { kind: "LIVE", status: "PUBLISHED" } }, select: { id: true } });
      if (!open) return { ok: false, error: "class.error.slotClosed" };
      const h = await headers();
      const { name, email, password, occupation, district } = d.data;
      const made = await registerUser({
        name, email, password, admission: { phone, occupation, district },
        ip: getClientIp(h.get("x-forwarded-for")), userAgent: h.get("user-agent")?.slice(0, 256) || undefined, deviceToken: await readDeviceToken(),
      });
      userId = made.userId;
      if (made.signedIn) await setSignInCookies(made.signedIn);
    }
    const order = await placeOrder(userId!, slot.data);
    if (order.status === "PAID") await mailAdmitted(order.id);
  } catch (e) {
    return fail("admitAction", e);
  }
  revalidatePath("/", "layout");
  redirect("/portal");
}

/** Another slot while the payment is still open, or a coupon. */
export async function changeOrderAction(form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const slot = slotField.safeParse(text(form, "slot"));
  const coupon = text(form, "coupon").trim().slice(0, 60);
  if (!slot.success || (form.has("coupon") && !coupon)) return { ok: false, error: "class.error.form" };
  try {
    const order = await placeOrder(user.id, slot.data, coupon || undefined);
    if (order.status === "PAID") await mailAdmitted(order.id);
    revalidatePath("/portal", "layout");
    return { ok: true };
  } catch (e) {
    return fail("changeOrderAction", e);
  }
}

export async function submitPaymentAction(form: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const method = text(form, "method");
  try {
    await submitPayment(user.id, { method: method as PayMethod, from: text(form, "from"), trx: text(form, "trx") });
    await mailPaymentToCheck(user.id);
    revalidatePath("/portal", "layout");
    return { ok: true };
  } catch (e) {
    return fail("submitPaymentAction", e);
  }
}
