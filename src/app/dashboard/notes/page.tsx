import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { Panel } from "@/components/portal/Shell";
import { formatDateTime } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { deleteNoteAction } from "@/server/study/actions";
import { listAllNotes } from "@/server/study/notes";

export const metadata = { title: "My notes" };

export default async function NotesPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const groups = await listAllNotes(user.id);
  const errors = learnErrors(t);
  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("notes.pageTitle")}</h1>
      {groups.length === 0 ? (
        <Panel title={t("notes.pageTitle")}>
          <p className="text-slate-600">{t("notes.pageEmpty")}</p>
        </Panel>
      ) : (
        groups.map((g) => (
          <Panel key={g.lessonId} title={g.lessonTitle}>
            <p className="-mt-2 mb-3 text-sm text-slate-600">
              <Link href={`/learn/${encodeURIComponent(g.courseSlug)}/${encodeURIComponent(g.lessonId)}`} className="text-brand-700 hover:underline">
                {g.courseTitle} →
              </Link>
            </p>
            <ul className="space-y-3">
              {g.notes.map((n) => (
                <li key={n.id} className="flex items-start justify-between gap-3 rounded-sm border border-slate-200 p-3">
                  <div className="min-w-0">
                    <p className="whitespace-pre-wrap break-words">{n.body}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDateTime(n.createdAt, lang)}</p>
                  </div>
                  <ActionButton action={deleteNoteAction.bind(null, n.id)} label={t("notes.delete")} pendingLabel={t("learn.working")} errors={errors} />
                </li>
              ))}
            </ul>
          </Panel>
        ))
      )}
    </main>
  );
}
