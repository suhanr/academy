"use client";

import { Icon } from "@/components/ui/Icon";
import { useBuilder, useEnv } from "./context";

/** Whether the work is safe. Shown at the top of the page and inside an open lesson. */
export function SaveNote({ className = "" }: { className?: string }) {
  const { store, t } = useEnv();
  const save = useBuilder((s) => s.save);
  // Half-written quizzes and practices stay here until they are complete.
  const unfinished = useBuilder((s) => Object.values(s.drafts).some((d) => d.input === null));
  const failed = save === "failed" || save === "conflict";
  return (
    <span className={`flex min-h-8 items-center gap-2 text-[15px] ${failed ? "text-rose-700" : "text-slate-700"} ${className}`}>
      <span role="status" className="flex items-center gap-2">
        {save === "saved" && !unfinished ? <Icon name="check" className="h-4 w-4 text-brand-600" /> : null}
        {save === "saving" ? <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-600 motion-reduce:animate-none" /> : null}
        {t(failed ? "builder.save.failed" : save === "saving" ? "builder.save.saving" : unfinished ? "builder.save.unfinished" : "builder.save.saved")}
      </span>
      {save === "failed" ? <button type="button" onClick={() => void store.flush()} className="min-h-11 cursor-pointer px-2 font-semibold underline underline-offset-4">{t("builder.retry")}</button> : null}
    </span>
  );
}
