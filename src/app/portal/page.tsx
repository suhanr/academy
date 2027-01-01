import type { Metadata } from "next";
import Link from "next/link";
import { LinkText } from "@/components/classes/LinkText";
import { MeetingRow } from "@/components/classes/MeetingRow";
import { NextClass } from "@/components/classes/NextClass";
import { PayBox } from "@/components/classes/PayBox";
import { Empty, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { getPublishedLiveCourse } from "@/server/classes/course";
import { listOpenSlots } from "@/server/classes/slots";
import { getPortal } from "@/server/classes/student";
import { nextOpenAssignment } from "@/server/portal/inbox";
import { listNoticesForStudent } from "@/server/portal/notices";
import { friendlyAgo, friendlyTime } from "@/server/portal/when";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.nav.label") };
}

const more = "inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline";

export default async function LivePortalPage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const portal = await getPortal(user.id);

  if (!portal.slot) {
    if (portal.order) {
      const course = await getPublishedLiveCourse();
      return (
        <main>
          <PayBox order={portal.order} slots={course ? await listOpenSlots(course.id) : []} />
        </main>
      );
    }
    return (
      <main>
        <Empty>
          <p>{t(user.role === "ADMIN" ? "class.home.admin" : "class.home.none")}</p>
          <Link href={user.role === "ADMIN" ? "/admin" : "/admission"} className="btn-gloss">
            {t(user.role === "ADMIN" ? "nav.admin" : "class.cta.admit")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </Empty>
      </main>
    );
  }

  const [task, notices] = await Promise.all([nextOpenAssignment(user.id), listNoticesForStudent(user.id, 3, portal.slot.courseId)]);
  const { next, meetings, attendance, slot } = portal;
  const n = (v: number) => formatNumber(v, lang);
  const coming = meetings.filter((m) => m.phase !== "over" && m.id !== next?.id).slice(0, 4);
  return (
    <main className="space-y-5">
      <h1 className="sr-only">{t("class.nav.home")}</h1>
      {next ? <NextClass meeting={next} hasLink={slot.hasLink} /> : <section className="bg-ink p-6 text-[18px] leading-relaxed text-white tb:p-8">{t(meetings.length > 0 ? "class.home.done" : "class.home.soon")}</section>}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={t("class.home.task")}>
          {task ? (
            <>
              <p className="text-[19px] font-medium leading-snug">{task.title}</p>
              {task.dueAt ? <p className="mt-1 text-[16px] text-slate-700">{fill(t("class.home.due"), { time: friendlyTime(task.dueAt, lang) })}</p> : null}
              <Link href={`/portal/homework#a-${encodeURIComponent(task.id)}`} className={`${more} mt-2`}>
                {t("class.home.write")}
                <Icon name="arrowRight" className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <p className="text-[17px] leading-relaxed text-slate-700">{t("class.home.noTask")}</p>
          )}
        </Panel>
        <Panel title={t("class.home.attendance")}>
          {attendance.held > 0 ? (
            <p className="text-[17px] leading-relaxed">{fill(t("class.home.present"), { a: n(attendance.present), b: n(attendance.held) })}</p>
          ) : (
            <p className="text-[17px] leading-relaxed text-slate-700">{t("class.home.noneHeld")}</p>
          )}
        </Panel>
      </div>

      {coming.length > 0 ? (
        <Panel title={t("class.home.coming")} aside={<Link href="/portal/routine" className={more}>{t("class.home.all")}</Link>}>
          <ul className="border-b border-slate-200">
            {coming.map((m) => <MeetingRow key={m.id} meeting={m} lang={lang} t={t} href={`/portal/class/${encodeURIComponent(m.id)}`} />)}
          </ul>
        </Panel>
      ) : null}

      {notices.length > 0 ? (
        <Panel title={t("class.nav.notices")} aside={<Link href="/portal/notices" className={more}>{t("class.home.all")}</Link>}>
          <ul className="divide-y divide-slate-200 border-t border-slate-200">
            {notices.map((x) => (
              <li key={x.id} className="py-4 last:pb-0">
                <p className="text-[15px] text-slate-600">{friendlyAgo(x.publishedAt, lang)}</p>
                <p className="mt-0.5 break-words text-[18px] font-medium leading-snug">{x.title}</p>
                {x.body ? <LinkText text={x.body} className="mt-1 text-[16px] leading-relaxed text-slate-700" /> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </main>
  );
}
