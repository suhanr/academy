import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { getLang, getT } from "@/lib/i18n";
import { saveDeckAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { db } from "@/lib/db";
import { formatCardText, getDeckForEdit } from "@/server/study/flashcards";

export default async function AdminCardsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const course = await db.course.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!course) notFound();
  const deck = await getDeckForEdit(course.id);
  const t = getT(await getLang());
  return (
    <main className="max-w-2xl space-y-5">
      <header className="space-y-2">
        <Link href={`/admin/courses/${encodeURIComponent(course.id)}`} className="text-sm underline">
          {t("common.back")}
        </Link>
        <h1 className="text-3xl">
          {t("admin.cards.title")}: {course.title}
        </h1>
        <p className="text-slate-700">{t("admin.cards.intro")}</p>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-800">{t("admin.cards.example")}</pre>
      </header>
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <AdminForm action={saveDeckAction.bind(null, course.id)} submitLabel={t("admin.cards.save")} pendingLabel={t("admin.working")} successMessage={t("admin.saved")} errors={adminErrors(t)}>
          <AdminField id="cards" name="cards" label={t("admin.cards.field")} kind="textarea" rows={16} maxLength={100000} defaultValue={formatCardText(deck)} />
        </AdminForm>
      </section>
    </main>
  );
}
