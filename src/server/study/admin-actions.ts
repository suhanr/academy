"use server";

// The trainer's side of the study tools. Every export is a public HTTP endpoint: export ONLY async
// functions; `requireAdmin()` runs FIRST; the admin's id goes to the service for the audit log.

import { revalidatePath } from "next/cache";
import type { AdminResult } from "@/server/admin/result";
import { runAdminAction } from "@/server/admin/run";
import { requireAdmin } from "@/server/auth/guards";
import { answerQuestion } from "./questions";

export async function answerQuestionAction(questionId: string, form: FormData): Promise<AdminResult> {
  const admin = await requireAdmin();
  if (typeof questionId !== "string" || questionId.length > 64 || !(form instanceof FormData)) return { ok: false, error: "admin.error.invalidInput" };
  return runAdminAction("answerQuestionAction", async () => {
    await answerQuestion(questionId, form.get("answer"), admin.id);
    revalidatePath("/admin", "layout");
    revalidatePath("/dashboard");
    return { ok: true } as const;
  });
}
