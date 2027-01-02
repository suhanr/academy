import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { FilterLinks, hrefWith, Pager, readList, SearchBox } from "@/components/portal/ListTools";
import { TOOLS } from "@/components/portal/list-style";
import { Empty, PageHead } from "@/components/portal/Shell";
import { fill } from "@/lib/fill";
import { formatBdt, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { payMethodKey } from "@/lib/pay";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { confirmPaymentAction, rejectPaymentAction } from "@/server/classes/actions";
import { ADMISSION_VIEWS, countAdmissions, listAdmissions } from "@/server/classes/admission";
import { isPast } from "@/server/portal/when";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.adm.admissions") };
}

const SIZE = 25;
const PATH = "/admin/admissions";

export default async function AdmissionsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const params = await searchParams;
  const view = ADMISSION_VIEWS.find((v) => v === params.view) ?? "check";
  const { q, page } = readList(params);
  const [{ rows, total }, counts] = await Promise.all([listAdmissions(view, { q, page, size: SIZE }), countAdmissions()]);
  const errors = adminErrors(t);
  const keep = view === "check" ? undefined : view;
  const label = (v: (typeof ADMISSION_VIEWS)[number]) => `${t(`class.adm.view.${v}`)}${v === "check" || v === "waiting" ? ` (${formatNumber(counts[v], lang)})` : ""}`;
  return (
    <main className="space-y-5">
      <PageHead title={t("class.adm.admissions")} intro={t("class.adm.admissionsIntro")} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterLinks label={t("admin.orders.filterLabel")} items={ADMISSION_VIEWS.map((v) => ({ label: label(v), href: hrefWith(PATH, { view: v === "check" ? undefined : v, q }), active: v === view }))} />
        <SearchBox path={PATH} q={q} label={t("class.adm.searchAdmission")} keep={{ view: keep }} />
      </div>
      {rows.length === 0 ? <Empty>{t(q ? "portal2.list.noMatch" : (`class.adm.none.${view}` as MessageKey))}</Empty> : null}
      <ul className="space-y-4">
        {rows.map((a) => (
          <li key={a.orderId} className="grid gap-x-8 gap-y-4 bg-white p-5 tb:grid-cols-[3fr_3fr_auto] tb:p-6">
            <div className="min-w-0">
              <h2 className="break-words text-[20px] font-medium leading-snug">{a.name}</h2>
              <p className="mt-1 text-[16px] leading-relaxed text-slate-700">
                {a.phone ? <a href={`tel:${a.phone}`} className="inline-flex min-h-8 items-center hover:underline">{a.phone}</a> : null}
                <span className="block break-all">{a.email}</span>
                {a.occupation || a.district ? <span className="block">{[a.occupation, a.district].filter(Boolean).join(", ")}</span> : null}
              </p>
              <p className="mt-2 text-[16px]"><Link href={`/admin/slots/${encodeURIComponent(a.slotId)}`} className="font-medium text-brand-700 underline-offset-4 hover:underline">{a.slot}</Link></p>
            </div>
            <div className="min-w-0 text-[16px] leading-relaxed">
              <p className="jost text-[28px] leading-[1.2]!">{formatBdt(a.amountBdt, lang)}</p>
              {a.discountBdt > 0 ? <p className="text-slate-700">{fill(t("class.pay.discount"), { code: a.couponCode ?? "" })}: {formatBdt(a.discountBdt, lang)}</p> : null}
              {a.trx ? (
                <p className="mt-1">
                  {t(payMethodKey(a.method))}, {a.from}
                  <span translate="no" className="block select-all break-all text-[18px] font-medium">{a.trx}</span>
                </p>
              ) : null}
              <p className="mt-1 text-[15px] text-slate-600">
                {a.status === "PAID" && a.paidAt
                  ? fill(t("class.adm.paidAt"), { time: formatDateTime(a.paidAt, lang) })
                  : a.submittedAt && a.trx
                    ? fill(t("class.adm.sentAt"), { time: formatDateTime(a.submittedAt, lang) })
                    : fill(t("class.adm.askedAt"), { time: formatDateTime(a.createdAt, lang) })}
                {view === "waiting" && a.heldUntil ? <span className="block">{isPast(a.heldUntil) ? t("class.adm.holdOver") : fill(t("class.adm.heldUntil"), { time: formatDateTime(a.heldUntil, lang) })}</span> : null}
                {view === "waiting" && a.rejectedAt ? <span className="block text-amber-800">{t("class.adm.wasRejected")}</span> : null}
              </p>
            </div>
            {a.status === "PENDING" ? (
              <div className={`${TOOLS} tb:max-w-[260px] tb:flex-col`}>
                <ActionButton action={confirmPaymentAction.bind(null, a.orderId)} label={t("class.adm.confirm")} variant="primary" pendingLabel={t("admin.working")} errors={errors} confirmText={fill(t(a.trx ? "class.adm.confirmSure" : "class.adm.confirmNoTrx"), { name: a.name, amount: formatBdt(a.amountBdt, lang) })} confirmLabel={t("class.adm.confirmYes")} cancelLabel={t("admin.cancel")} ariaLabel={`${t("class.adm.confirm")}: ${a.name}`} />
                {a.trx ? <ActionButton action={rejectPaymentAction.bind(null, a.orderId)} label={t("class.adm.reject")} pendingLabel={t("admin.working")} errors={errors} confirmText={t("class.adm.rejectSure")} confirmLabel={t("class.adm.rejectYes")} cancelLabel={t("admin.cancel")} ariaLabel={`${t("class.adm.reject")}: ${a.name}`} /> : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Pager path={PATH} page={page} total={total} size={SIZE} keep={{ view: keep, q }} />
    </main>
  );
}
