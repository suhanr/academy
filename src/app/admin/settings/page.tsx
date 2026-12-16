import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { getLang, getT } from "@/lib/i18n";
import { saveHeroVideoAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getSetting } from "@/server/settings/service";

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const videoUrl = await getSetting("hero.videoUrl");
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-bold">{t("admin.settings.title")}</h1>
      <section className="max-w-2xl space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <h2 className="text-lg font-semibold">{t("admin.settings.hero.title")}</h2>
        <p className="text-sm text-slate-700">{t("admin.settings.hero.help")}</p>
        <AdminForm
          action={saveHeroVideoAction}
          submitLabel={t("admin.settings.save")}
          pendingLabel={t("admin.settings.saving")}
          successMessage={t("admin.settings.saved")}
          errors={adminErrors(t)}
        >
          <AdminField id="videoUrl" name="videoUrl" label={t("admin.settings.hero.label")} kind="url" defaultValue={videoUrl} maxLength={300} />
        </AdminForm>
      </section>
    </main>
  );
}
