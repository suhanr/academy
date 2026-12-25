"use client";

import { useRouter } from "next/navigation";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { gradeSubmissionAction } from "@/server/admin/actions";
import { useSay } from "./Act";
import { FORM } from "./list-style";

type Labels = Record<"score" | "feedback" | "save" | "saving" | "done", string>;

/** Mark and feedback for one answer. After saving, the page goes on to `nextHref`. */
export function GradeForm({ id, score, feedback, nextHref, labels, errors }: { id: string; score: number | null; feedback: string; nextHref: string; labels: Labels; errors: Record<string, string> }) {
  const router = useRouter();
  const say = useSay();
  return (
    <AdminForm
      action={async (form) => {
        const result = await gradeSubmissionAction(id, form);
        if (result.ok) {
          say(labels.done);
          router.push(nextHref);
        }
        return result;
      }}
      submitLabel={labels.save}
      pendingLabel={labels.saving}
      errors={errors}
      className={FORM}
    >
      <AdminField id="grade-score" name="score" label={labels.score} kind="number" defaultValue={score} required />
      <AdminField id="grade-feedback" name="feedback" label={labels.feedback} kind="textarea" rows={6} maxLength={5000} defaultValue={feedback} />
    </AdminForm>
  );
}
