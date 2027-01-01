import type { Metadata } from "next";
import Link from "next/link";
import { FilterLinks, hrefWith, Pager, readList, SearchBox } from "@/components/portal/ListTools";
import { Empty, PageHead } from "@/components/portal/Shell";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { LEARNERS_PER_PAGE, listLearners } from "@/server/classes/admin";
import { getLiveCourse } from "@/server/classes/course";
import { listSlots } from "@/server/classes/slots";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.students.title") };
}

const PATH = "/admin/learners";

export default async function LearnersPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const params = await searchParams;
  const { q, page } = readList(params);
  const course = await getLiveCourse();
  const slots = course ? await listSlots(course.id) : [];
  const slotId = slots.find((s) => s.id === params.slot)?.id;
  const { rows, total } = course ? await listLearners(course.id, { q, page, slotId }) : { rows: [], total: 0 };
  const n = (v: number) => formatNumber(v, lang);
  const th = "py-3 pr-4 font-normal";
  return (
    <main className="space-y-5">
      <PageHead title={t("admin.students.title")} intro={t("class.adm.learnersIntro")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {slots.length > 1 ? <FilterLinks label={t("class.adm.slots")} items={[{ label: t("class.adm.allSlots"), href: hrefWith(PATH, { q }), active: !slotId }, ...slots.map((s) => ({ label: s.name, href: hrefWith(PATH, { slot: s.id, q }), active: s.id === slotId }))]} /> : null}
        <SearchBox path={PATH} q={q} label={t("class.adm.searchLearner")} keep={{ slot: slotId }} />
      </div>
      {rows.length === 0 ? (
        <Empty>{t(q ? "portal2.list.noMatch" : "class.adm.noLearners")}</Empty>
      ) : (
        <div className="sm:bg-white sm:px-6 sm:pb-3">
          <table className="rtable w-full text-left text-[16px]">
            <caption className="sr-only">{t("admin.students.title")}</caption>
            <thead className="text-[15px] text-slate-600">
              <tr className="border-b border-slate-300">
                <th scope="col" className={th}>{t("admin.students.colName")}</th>
                <th scope="col" className={th}>{t("class.adm.phone")}</th>
                <th scope="col" className={th}>{t("class.adm.slot")}</th>
                <th scope="col" className={th}>{t("class.home.attendance")}</th>
                <th scope="col" className="py-3 font-normal">{t("class.adm.joined")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-slate-200 align-top">
                  <td data-label="" className="py-4 pr-4">
                    <Link href={`${PATH}/${encodeURIComponent(s.id)}`} className="text-[17px] font-medium text-brand-700 underline-offset-4 hover:underline">{s.name}</Link>
                    <span className="block wrap-anywhere text-[15px] text-slate-600">{s.email}</span>
                  </td>
                  <td data-label={t("class.adm.phone")} className="py-4 pr-4">{s.phone ? <a href={`tel:${s.phone}`} className="hover:underline">{s.phone}</a> : ""}</td>
                  <td data-label={t("class.adm.slot")} className="py-4 pr-4">{s.slotName}</td>
                  <td data-label={t("class.home.attendance")} className="py-4 pr-4">{n(s.present)}/{n(s.held)}</td>
                  <td data-label={t("class.adm.joined")} className="py-4 text-slate-700">{formatDate(s.joinedAt, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager path={PATH} page={page} total={total} size={LEARNERS_PER_PAGE} keep={{ slot: slotId, q }} />
    </main>
  );
}
