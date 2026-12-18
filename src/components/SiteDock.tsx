import { DockBar } from "@/components/fx/DockBar";
import { TopTabs } from "@/components/fx/TopTabs";
import { getLang, getT } from "@/lib/i18n";
import { getCurrentUser } from "@/server/auth/guards";
import { getFeaturedSlug } from "@/server/home/featured";

/** The floating bottom bar and the home page's chapter tabs, built once in the layout. */
export async function SiteDock() {
  const t = getT(await getLang());
  const [user, featured] = await Promise.all([getCurrentUser(), getFeaturedSlug()]);
  const courseHref = featured ? `/courses/${featured}` : "/courses";
  const links = [
    { href: courseHref, label: t("nav.course") },
    { href: "/#method", label: t("nav.method") },
    { href: "/#faq", label: t("nav.faq") },
    { href: "/about", label: t("nav.about") },
    { href: "/live", label: t("nav.live") },
  ];
  // Code-style names, the same in both languages; the home page sets matching ids on its chapters.
  const tabs = [
    { id: "top", label: "Index.page" },
    { id: "belief", label: "Belief.section" },
    ...(featured ? [{ id: "curriculum", label: "Course.section" }] : []),
    ...(featured ? [{ id: "method", label: "Method.section" }] : []),
    { id: "faq", label: "FAQ.section" },
    { id: "apply", label: "Apply.section" },
  ];
  return (
    <>
      <TopTabs tabs={tabs} />
      <DockBar
        links={links}
        loginLabel={t("nav.student")}
        ctaLabel={user ? t("nav.myLearning") : t("nav.register")}
        ctaHref={user ? "/dashboard" : "/register"}
        brand={t("brand.name")}
      />
    </>
  );
}
