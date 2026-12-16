"use server";

// Every export of this file is a publicly callable HTTP endpoint (Next server
// action). Rules: export ONLY async functions; `requireUser()` runs FIRST,
// before the argument is looked at; the acting user always comes from the
// session and the price always from the course row, never from the caller.

import { revalidatePath } from "next/cache";
import type { MessageKey } from "@/lib/i18n/en";
import { requireUser } from "@/server/auth/guards";
import { createOrder } from "@/server/payments/orders";
import { OrderError } from "@/server/payments/errors";
import { enrollErrorKey, isExpectedEnrollError } from "./error-key";

export type EnrollResult =
  | { ok: true; status: "ENROLLED" | "PENDING_PAYMENT" }
  | { ok: false; error: MessageKey };

/** Logs only the error's name and the first line of its message: never stacks, SQL or ids. */
function logUnexpected(e: unknown): void {
  if (e instanceof Error) {
    const firstLine = e.message.trim().split("\n")[0]?.slice(0, 200) ?? "";
    console.error(`enrollAction: unexpected error: ${e.name}: ${firstLine}`);
  } else {
    console.error("enrollAction: unexpected error: non-Error value thrown");
  }
}

function revalidate(): void {
  revalidatePath("/courses/[slug]", "page");
  revalidatePath("/dashboard");
}

/**
 * Free course: enrolled at once. Paid course: a PENDING order is created (or the
 * existing one reused) and the trainer confirms payment manually until a payment
 * gateway is added.
 */
export async function enrollAction(courseId: string): Promise<EnrollResult> {
  const user = await requireUser();
  if (typeof courseId !== "string" || courseId.length === 0 || courseId.length > 64) {
    return { ok: false, error: "enroll.error.invalid" };
  }
  try {
    const order = await createOrder(user.id, courseId);
    revalidate();
    return { ok: true, status: order.status === "PAID" ? "ENROLLED" : "PENDING_PAYMENT" };
  } catch (e) {
    if (e instanceof OrderError && e.code === "ALREADY_ENROLLED") {
      revalidate();
      return { ok: true, status: "ENROLLED" };
    }
    if (!isExpectedEnrollError(e)) logUnexpected(e);
    return { ok: false, error: enrollErrorKey(e) };
  }
}
