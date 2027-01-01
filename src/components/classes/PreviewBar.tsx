import { fill } from "@/lib/fill";
import { getLang, getT } from "@/lib/i18n";
import { SITE_NAMES } from "@/lib/site";
import { previewSiteAction } from "@/server/site/actions";
import { getPublicSite, getSite } from "@/server/site/mode";

/** Stands over the admin pages while this admin looks at the site that visitors do not see. */
export async function AdminPreviewBar() {
  const [site, open] = await Promise.all([getSite(), getPublicSite()]);
  if (site === open) return null;
  const lang = await getLang();
  const t = getT(lang);
  return (
    <form action={previewSiteAction.bind(null, "")} className="mb-5 flex flex-wrap items-center justify-between gap-3 border-l-4 border-amber-600 bg-amber-50 px-4 py-3">
      <p className="min-w-0 flex-1 basis-60 text-[16px] leading-relaxed">{fill(t("class.adm.previewing"), { site: SITE_NAMES[site][lang], open: SITE_NAMES[open][lang] })}</p>
      <button type="submit" className="min-h-11 cursor-pointer border border-slate-400 bg-white px-4 text-[16px] font-medium hover:bg-slate-100">{t("class.adm.previewEnd")}</button>
    </form>
  );
}
