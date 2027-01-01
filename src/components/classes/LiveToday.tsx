import Link from "next/link";
import { MeetingRow } from "@/components/classes/MeetingRow";
import { Panel } from "@/components/portal/Shell";
import { Icon, type IconName } from "@/components/ui/Icon";
import { db } from "@/lib/db";
import { formatBdt, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { getSetup, listComingMeetings, SETUP_STEPS, type SetupStep } from "@/server/classes/admin";
import { countAdmissions } from "@/server/classes/admission";
import { getLiveCourse } from "@/server/classes/course";
import { countPendingSubmissions } from "@/server/portal/assignments";
import { countUnseenEvents } from "@/server/security/events";
import { friendlyTime } from "@/server/portal/when";

const STEP_HREF: Record<SetupStep, string> = { course: "/admin/syllabus", slot: "/admin/slots", link: "/admin/slots", pay: "/admin/settings#pay", publish: "/admin/syllabus", switch: "/admin/settings#site" };
const QUICK: { key: MessageKey; href: string; icon: IconName }[] = [
  { key: "admin.notices.new", href: "/admin/notices", icon: "megaphone" },
  { key: "class.adm.newTask", href: "/admin/assignments#new", icon: "file" },
  { key: "class.adm.slots", href: "/admin/slots", icon: "calendar" },
  { key: "admin.cp.new", href: "/admin/coupons", icon: "ticket" },
];

/** The admin's first page on the live site: what waits, and the classes that come. */
export async function LiveToday() {
  const lang = await getLang();
  const t = getT(lang);
  const n = (v: number) => formatNumber(v, lang);
  const course = await getLiveCourse();
  const [setup, admissions, grading, alerts, coming, students, income] = await Promise.all([
    getSetup(),
    countAdmissions(),
    countPendingSubmissions("LIVE"),
    countUnseenEvents(),
    course ? listComingMeetings(course.id) : [],
    course ? db.enrollment.count({ where: { courseId: course.id, batchId: { not: null } } }) : 0,
    course ? db.order.aggregate({ where: { courseId: course.id, status: "PAID" }, _sum: { amountBdt: true } }) : null,
  ]);
  const ready = SETUP_STEPS.every((s) => setup[s]);
  const waiting = (
    [
      { key: "class.adm.todo.check", count: admissions.check, href: "/admin/admissions" },
      { key: "class.adm.todo.grading", count: grading, href: "/admin/assignments" },
      { key: "portal2.todo.alerts", count: alerts, href: "/admin/security" },
    ] satisfies { key: MessageKey; count: number; href: string }[]
  ).filter((w) => w.count > 0);

  return (
    <main className="space-y-5">
      <section className="bg-ink p-6 text-white tb:p-8" aria-labelledby="todo-title">
        <h1 id="todo-title" className="jost text-[32px] leading-[1.2]! tb:text-[40px]">{t(!ready ? "class.adm.setupTitle" : waiting.length > 0 ? "portal2.todo.title" : "portal2.todo.clear")}</h1>
        {!ready ? (
          <>
            <p className="mt-2 max-w-2xl text-[17px] leading-relaxed text-white/80">{t("class.adm.setupIntro")}</p>
            <ol className="mt-5 border-b border-white/15">
              {SETUP_STEPS.map((s) => (
                <li key={s} className="border-t border-white/15">
                  <Link href={STEP_HREF[s]} className="flex min-h-14 items-center gap-4 py-2 text-[17px] leading-snug transition-colors hover:text-sky">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center ${setup[s] ? "bg-emerald-600" : "border border-white/40"}`}>{setup[s] ? <Icon name="check" className="h-4 w-4" label={t("class.adm.done")} /> : null}</span>
                    <span className={`min-w-0 flex-1 ${setup[s] ? "text-white/65" : "font-medium"}`}>{t(`class.adm.setup.${s}`)}</span>
                    <Icon name="arrowRight" className="h-5 w-5" />
                  </Link>
                </li>
              ))}
            </ol>
          </>
        ) : null}
        {waiting.length > 0 ? (
          <ul className="mt-5 border-b border-white/15">
            {waiting.map((w) => (
              <li key={w.key} className="border-t border-white/15">
                <Link href={w.href} className="flex min-h-14 items-center gap-4 py-2 text-[17px] leading-snug transition-colors hover:text-sky">
                  <span className="jost min-w-10 text-[28px] leading-none!">{n(w.count)}</span>
                  <span className="min-w-0 flex-1">{t(w.key)}</span>
                  <Icon name="arrowRight" className="h-5 w-5" />
                </Link>
              </li>
            ))}
          </ul>
        ) : ready ? (
          <p className="mt-2 text-[17px] leading-relaxed text-white/80">{t("class.adm.clear")}</p>
        ) : null}
      </section>

      <Panel title={t("class.adm.coming")}>
        {coming.length === 0 ? <p className="text-[16px] text-slate-700">{t("class.adm.noComing")}</p> : null}
        <ul className={coming.length > 0 ? "border-b border-slate-200" : ""}>
          {coming.map((m) => <MeetingRow key={m.id} meeting={m} lang={lang} t={t} href={`/admin/classes/${encodeURIComponent(m.id)}`} state={m.hasLink ? `${m.slotName}, ${friendlyTime(m.startsAt, lang)}` : t("class.adm.linkMissing")} />)}
        </ul>
      </Panel>

      <Panel title={t("admin.ov.quick")}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {QUICK.map((q) => (
            <li key={q.key}>
              <Link href={q.href} className="flex min-h-14 items-center gap-3 border border-slate-300 px-4 text-[17px] transition-colors hover:border-brand-600 hover:text-brand-700">
                <Icon name={q.icon} className="h-4 w-4 text-brand-600" />
                {t(q.key)}
              </Link>
            </li>
          ))}
        </ul>
        {course ? <p className="mt-4 text-[16px] leading-relaxed text-slate-700">{t("class.adm.totals").replace("{n}", n(students)).replace("{v}", formatBdt(income?._sum.amountBdt ?? 0, lang))}</p> : null}
      </Panel>
    </main>
  );
}
