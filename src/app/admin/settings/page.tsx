import type { Metadata } from "next";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { SitePanel } from "@/components/classes/SitePanel";
import { FORM } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { getLang, getT } from "@/lib/i18n";
import { BANK_MAX } from "@/lib/pay";
import { saveContactAction, saveHeroVideoAction, saveHomeSettingsAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { savePayToAction } from "@/server/classes/actions";
import { getContact } from "@/server/settings/contact";
import { getPayTo } from "@/server/settings/pay-to";
import { getSetting } from "@/server/settings/service";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.settings.title") };
}

export default async function AdminSettingsPage() {
  await requireAdminPage();
  const t = getT(await getLang());
  const live = (await getSite()) === "live";
  const payTo = live ? await getPayTo() : null;
  const [video, featured, heroImage, courses, contact] = await Promise.all([getSetting("hero.video"), getSetting("home.featuredCourse"), getSetting("hero.image"), listCourseOptions(), getContact()]);
  const form = { submitLabel: t("admin.settings.save"), pendingLabel: t("admin.settings.saving"), successMessage: t("admin.settings.saved"), errors: adminErrors(t), className: FORM };
  const help = "mb-5 text-[16px] leading-relaxed text-slate-700";
  return (
    <main className="space-y-5">
      <PageHead title={t("admin.settings.title")} />
      {payTo ? (
        <Panel id="pay" title={t("class.adm.payTo")} className="max-w-3xl">
          <p className={help}>{t("class.adm.payToHelp")}</p>
          <AdminForm action={savePayToAction} {...form}>
            <AdminField id="bkash" name="bkash" label={t("class.pay.bkash")} defaultValue={payTo.bkash} maxLength={20} />
            <AdminField id="nagad" name="nagad" label={t("class.pay.nagad")} defaultValue={payTo.nagad} maxLength={20} />
            <AdminField id="rocket" name="rocket" label={t("class.pay.rocket")} hint={t("class.adm.rocketHint")} defaultValue={payTo.rocket} maxLength={20} />
            <AdminField id="bank" name="bank" kind="textarea" rows={8} label={t("class.pay.bank")} hint={t("class.adm.bankHint")} defaultValue={payTo.bank} maxLength={BANK_MAX} />
          </AdminForm>
        </Panel>
      ) : null}
      {live ? null : (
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
      )}
      <Panel title={t(live ? "class.adm.contact" : "public.contact.set.title")} className="max-w-3xl">
        <p className={help}>{t(live ? "class.adm.contactHelp" : "public.contact.set.help")}</p>
        <AdminForm action={saveContactAction} {...form}>
          <AdminField id="phone" name="phone" label={t("public.contact.phone")} defaultValue={contact.phone} maxLength={40} />
          <AdminField id="email" name="email" kind="email" label={t("public.contact.email")} defaultValue={contact.email} maxLength={254} />
          {live ? <input type="hidden" name="payment" value={contact.payment} /> : <AdminField id="payment" name="payment" kind="textarea" label={t("public.contact.set.pay")} hint={t("public.contact.set.payHint")} defaultValue={contact.payment} maxLength={1000} />}
        </AdminForm>
      </Panel>
      {live ? null : (
      <Panel title={t("admin.settings.hero.title")} className="max-w-3xl">
        <p className={help}>{t("admin.settings.hero.help")}</p>
        <AdminForm action={saveHeroVideoAction} {...form}>
          <MediaPicker name="video" kind="video" label={t("admin.settings.hero.label")} labels={mediaLabels(t)} defaultValue={video} />
          <MediaPicker name="heroImage" label={t("admin.settings.hero.thumb")} labels={mediaLabels(t)} defaultValue={heroImage} />
        </AdminForm>
      </Panel>
      )}
      <SitePanel />
    </main>
  );
}
