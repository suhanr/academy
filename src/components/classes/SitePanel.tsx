import { ActionButton } from "@/components/admin/ActionButton";
import { Panel } from "@/components/portal/Shell";
import { fill } from "@/lib/fill";
import { getLang, getT } from "@/lib/i18n";
import { SITE_NAMES } from "@/lib/site";
import { adminErrors } from "@/server/admin/form-messages";
import { previewSiteAction, setSiteAction } from "@/server/site/actions";
import { getPublicSite, getSite } from "@/server/site/mode";

/** Which of the two sites visitors get, a look at the other one, and the switch. */
export async function SitePanel() {
  const [open, seen] = await Promise.all([getPublicSite(), getSite()]);
  const lang = await getLang();
  const t = getT(lang);
  const other = open === "live" ? "full" : "live";
  const name = SITE_NAMES[other][lang];
  return (
    <Panel id="site" title={t("class.adm.siteTitle")} className="max-w-3xl">
      <p className="text-[17px] font-medium">{fill(t("class.adm.siteNow"), { site: SITE_NAMES[open][lang] })}</p>
      <p className="mb-5 mt-1 text-[16px] leading-relaxed text-slate-700">{t("class.adm.siteHelp")}</p>
      <div className="flex flex-wrap items-start gap-3">
        {seen === open ? (
          <form action={previewSiteAction.bind(null, other)}>
            <button type="submit" className="min-h-11 cursor-pointer border border-slate-300 bg-white px-4 text-[15px] font-medium hover:bg-slate-100">{fill(t("class.adm.sitePreview"), { site: name })}</button>
          </form>
        ) : null}
        <ActionButton
          action={setSiteAction.bind(null, other)}
          label={fill(t("class.adm.siteSwitch"), { site: name })}
          pendingLabel={t("admin.working")}
          errors={adminErrors(t)}
          variant="primary"
          confirmText={fill(t("class.adm.siteSure"), { site: name })}
          confirmLabel={t("class.adm.siteYes")}
          cancelLabel={t("admin.cancel")}
        />
      </div>
    </Panel>
  );
}
