import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { getLang, getT } from "@/lib/i18n";
import { saveHeroVideoAction, saveHomeSettingsAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { getSetting } from "@/server/settings/service";

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const [videoUrl, featured, heroImage, courses] = await Promise.all([getSetting("hero.videoUrl"), getSetting("home.featuredCourse"), getSetting("hero.image"), listCourseOptions()]);
  return (
    <main className="space-y-5">
      <h1 className="text-3xl">{t("admin.settings.title")}</h1>
      <section className="sheet max-w-2xl space-y-3 p-6">
        <h2 className="text-lg">{t("admin.settings.home.title")}</h2>
        <p className="text-sm text-slate-700">{t("admin.settings.home.help")}</p>
        <AdminForm action={saveHomeSettingsAction} submitLabel={t("admin.settings.save")} pendingLabel={t("admin.settings.saving")} successMessage={t("admin.settings.saved")} errors={adminErrors(t)}>
          <AdminField
            id="featuredCourse"
            name="featuredCourse"
            label={t("admin.settings.home.course")}
            kind="select"
            defaultValue={featured}
            options={[
              { value: "", label: t("admin.settings.home.auto") },
              ...courses.map((c) => ({ value: c.id, label: c.status === "PUBLISHED" ? c.title : `${c.title} (${t("admin.status.draft")})` })),
            ]}
          />
        </AdminForm>
      </section>
      <section className="sheet max-w-2xl space-y-3 p-6">
        <h2 className="text-lg">{t("admin.settings.hero.title")}</h2>
        <p className="text-sm text-slate-700">{t("admin.settings.hero.help")}</p>
        <AdminForm action={saveHeroVideoAction} submitLabel={t("admin.settings.save")} pendingLabel={t("admin.settings.saving")} successMessage={t("admin.settings.saved")} errors={adminErrors(t)}>
          <AdminField id="videoUrl" name="videoUrl" label={t("admin.settings.hero.label")} kind="url" defaultValue={videoUrl} maxLength={300} />
          <MediaPicker name="heroImage" label={t("admin.settings.hero.thumb")} labels={mediaLabels(t)} defaultValue={heroImage} />
        </AdminForm>
      </section>
    </main>
  );
}
