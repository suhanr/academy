import type { Metadata } from "next";
import { NotesList } from "@/components/portal/NotesList";
import { Empty, PageHead } from "@/components/portal/Shell";
import { formatDate } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { learnErrors } from "@/server/learning/error-key";
import { listAllNotes } from "@/server/study/notes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("notes.pageTitle") };
}

export default async function NotesPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const groups = await listAllNotes(user.id);
  return (
    <main className="space-y-6">
      <PageHead title={t("notes.pageTitle")} />
      {groups.length === 0 ? (
        <Empty>{t("notes.pageEmpty")}</Empty>
      ) : (
        <NotesList
          groups={groups.map((g) => ({
            id: g.lessonId,
            title: g.lessonTitle,
            course: g.courseTitle,
            href: `/learn/${encodeURIComponent(g.courseSlug)}/${encodeURIComponent(g.lessonId)}`,
            notes: g.notes.map((note) => ({ id: note.id, body: note.body, date: formatDate(note.createdAt, lang) })),
          }))}
          labels={{
            search: t("portal2.notes.search"),
            none: t("portal2.notes.none"),
            open: t("portal2.notes.open"),
            delete: t("notes.delete"),
            ask: t("portal2.notes.ask"),
            yes: t("admin.confirm"),
            no: t("admin.cancel"),
            working: t("learn.working"),
          }}
          errors={learnErrors(t)}
        />
      )}
    </main>
  );
}
