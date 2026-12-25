import type { Metadata } from "next";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { FORM } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { getLang, getT } from "@/lib/i18n";
import { saveContactAction, saveHeroVideoAction, saveHomeSettingsAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { getContact } from "@/server/settings/contact";
import { getSetting } from "@/server/settings/service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.settings.title") };
}

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const [video, featured, heroImage, courses, contact] = await Promise.all([getSetting("hero.video"), getSetting("home.featuredCourse"), getSetting("hero.image"), listCourseOptions(), getContact()]);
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
      <Panel title={t("public.contact.set.title")} className="max-w-3xl">
        <p className={help}>{t("public.contact.set.help")}</p>
        <AdminForm action={saveContactAction} {...form}>
          <AdminField id="phone" name="phone" label={t("public.contact.phone")} defaultValue={contact.phone} maxLength={40} />
          <AdminField id="email" name="email" kind="email" label={t("public.contact.email")} defaultValue={contact.email} maxLength={254} />
          <AdminField id="payment" name="payment" kind="textarea" label={t("public.contact.set.pay")} hint={t("public.contact.set.payHint")} defaultValue={contact.payment} maxLength={1000} />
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
