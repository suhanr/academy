import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { Icon } from "@/components/ui/Icon";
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
      <header>
        <Link href={`/admin/courses/${encodeURIComponent(course.id)}`} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-brand-600 hover:text-brand-700">
          <Icon name="arrowLeft" className="h-4 w-4" />
          {course.title}
        </Link>
        <h1 className="jost text-[32px] normal-case tb:text-[40px]">{t("admin.cards.title")}</h1>
        <p className="mt-2 text-[16px] text-slate-700">{t("admin.cards.intro")}</p>
        <pre className="mt-3 whitespace-pre-wrap bg-white p-4 font-sans text-[15px] text-slate-800">{t("admin.cards.example")}</pre>
      </header>
      <section className="space-y-4 bg-white p-5 tb:p-7">
        <AdminForm action={saveDeckAction.bind(null, course.id)} submitLabel={t("admin.cards.save")} pendingLabel={t("admin.working")} successMessage={t("admin.saved")} errors={adminErrors(t)}>
          <AdminField id="cards" name="cards" label={t("admin.cards.field")} kind="textarea" rows={16} maxLength={100000} defaultValue={formatCardText(deck)} />
        </AdminForm>
      </section>
    </main>
  );
}
