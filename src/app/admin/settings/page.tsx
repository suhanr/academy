import type { Metadata } from "next";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { FORM } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { getLang, getT } from "@/lib/i18n";
import { saveHeroVideoAction, saveHomeSettingsAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { getSetting } from "@/server/settings/service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.settings.title") };
}

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const [video, featured, heroImage, courses] = await Promise.all([getSetting("hero.video"), getSetting("home.featuredCourse"), getSetting("hero.image"), listCourseOptions()]);
  const form = { submitLabel: t("admin.settings.save"), pendingLabel: t("admin.settings.saving"), successMessage: t("admin.settings.saved"), errors: adminErrors(t), className: FORM };
  const help = "mb-5 text-[16px] leading-relaxed text-slate-700";
  return (
    <main className="space-y-5">
      <PageHead title={t("admin.settings.title")} />
      <Panel title={t("admin.settings.home.title")} className="max-w-3xl">
        <p className={help}>{t("admin.settings.home.help")}</p>
        <AdminForm action={saveHomeSettingsAction} {...form}>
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
      </Panel>
      <Panel title={t("admin.settings.hero.title")} className="max-w-3xl">
        <p className={help}>{t("admin.settings.hero.help")}</p>
        <AdminForm action={saveHeroVideoAction} {...form}>
          <MediaPicker name="video" kind="video" label={t("admin.settings.hero.label")} labels={mediaLabels(t)} defaultValue={video} />
          <MediaPicker name="heroImage" label={t("admin.settings.hero.thumb")} labels={mediaLabels(t)} defaultValue={heroImage} />
        </AdminForm>
      </Panel>
    </main>
  );
}
