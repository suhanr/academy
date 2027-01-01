import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkText } from "@/components/classes/LinkText";
import { ModuleBody } from "@/components/classes/ModuleBody";
import { NextClass } from "@/components/classes/NextClass";
import { Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { moduleByKey } from "@/content/live-course";
import { fill } from "@/lib/fill";
import { formatClock, formatDay, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { requireUser } from "@/server/auth/guards";
import { getClass, getPortal } from "@/server/classes/student";
import { friendlyTime } from "@/server/portal/when";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.page") };
}

const DOOR: Record<string, MessageKey> = { early: "class.door.early", over: "class.door.over", cancelled: "class.door.cancelled", noLink: "class.noLink" };
const TASK = { open: "text-amber-800", SUBMITTED: "text-brand-700", GRADED: "text-emerald-800" } as const;

export default async function ClassPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const [found, portal, { door }] = await Promise.all([getClass(user.id, (await params).id), getPortal(user.id), searchParams]);
  if (!found || !portal.slot) notFound();
  const { meeting: m, files, tasks, before, after } = found;
  const more = moduleByKey(m.key);
  const numbers = Object.fromEntries(portal.meetings.filter((x) => x.key && x.number).map((x) => [x.key, x.number!]));
  const note = typeof door === "string" && door in DOOR ? t(DOOR[door]) : null;
  const size = (bytes: number) => (bytes < 1024 * 1024 ? `${formatNumber(Math.max(1, Math.round(bytes / 1024)), lang)} KB` : `${formatNumber(Math.round(bytes / 104_857.6) / 10, lang)} MB`);
  const side = "flex min-h-14 min-w-0 flex-1 items-center gap-3 bg-white px-4 py-2 text-[16px] leading-snug transition-colors hover:text-brand-700";
  return (
    <main className="space-y-5">
      <Link href="/portal/routine" className="inline-flex min-h-11 items-center gap-2 text-[16px] font-medium text-brand-700 hover:underline">
        <Icon name="arrowLeft" className="h-4 w-4" />
        {t("class.nav.routine")}
      </Link>
      {note ? <p role="alert" className="border-l-4 border-amber-600 bg-amber-50 p-4 text-[17px] leading-relaxed">{note}</p> : null}
      {m.phase !== "over" && !m.cancelled ? (
        <NextClass meeting={m} hasLink={portal.slot.hasLink} linked={false} />
      ) : (
        <section className="bg-ink p-6 text-white tb:p-8">
          <p className="label text-sky">{m.number ? fill(t("class.number"), { n: formatNumber(m.number, lang) }) : t("class.extra")}</p>
          <h1 className="jost mt-3 break-words text-[32px] leading-[1.25]! tb:text-[42px]">{m.title}</h1>
          <p className="mt-4 text-[17px] text-white/85">
            {formatDay(m.startsAt, lang)}, {formatClock(m.startsAt, lang)}. <span className="font-medium text-white">{t(m.cancelled ? "class.state.cancelled" : m.attended ? "class.state.present" : "class.state.held")}</span>
          </p>
        </section>
      )}
      {more ? (
        <Panel title={t("class.about")}>
          <ModuleBody module={more} description={m.description} numbers={numbers} t={t} tone="light" />
        </Panel>
      ) : m.description ? (
        <Panel title={t("class.about")}>
          <LinkText text={m.description} className="max-w-3xl text-[17px] leading-relaxed" />
        </Panel>
      ) : null}
      {m.note ? (
        <Panel title={t("class.note")}>
          <LinkText text={m.note} className="max-w-3xl border-l-4 border-brand-600 pl-5 text-[17px] leading-relaxed" />
        </Panel>
      ) : null}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={t("class.files")}>
          {files.length === 0 ? <p className="text-[16px] text-slate-700">{t("class.noFiles")}</p> : null}
          <ul className="space-y-2">
            {files.map((f) => (
              <li key={f.id}>
                <a href={`/api/lesson-files/${encodeURIComponent(f.id)}`} download className="flex min-h-14 items-center gap-3 bg-paper px-4 py-2 transition-colors hover:text-brand-700">
                  <Icon name="file" className="h-5 w-5 text-brand-600" />
                  <span className="min-w-0 flex-1 break-words text-[17px] font-medium">{f.title}</span>
                  <span className="text-[15px] text-slate-600">{size(f.sizeBytes)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={t("class.nav.homework")}>
          {tasks.length === 0 ? <p className="text-[16px] text-slate-700">{t("class.noTasks")}</p> : null}
          <ul className="space-y-2">
            {tasks.map((a) => (
              <li key={a.id}>
                <Link href={`/portal/homework#a-${encodeURIComponent(a.id)}`} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 bg-paper px-4 py-2 transition-colors hover:text-brand-700">
                  <span className="min-w-0 break-words text-[17px] font-medium">{a.title}</span>
                  <span className={`text-[15px] font-medium ${TASK[a.status]}`}>{t(`portal.assignments.status.${a.status}` as MessageKey)}</span>
                  {a.dueAt && a.status === "open" ? <span className="basis-full text-[15px] text-slate-600">{fill(t("class.home.due"), { time: friendlyTime(a.dueAt, lang) })}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <nav aria-label={t("class.around")} className="flex flex-col gap-3 tb:flex-row">
        {before ? (
          <Link href={`/portal/class/${encodeURIComponent(before.id)}`} className={side}>
            <Icon name="arrowLeft" className="h-4 w-4" />
            <span className="min-w-0"><span className="block text-[14px] text-slate-600">{t("class.before")}</span>{before.title}</span>
          </Link>
        ) : null}
        {after ? (
          <Link href={`/portal/class/${encodeURIComponent(after.id)}`} className={`${side} justify-end text-right`}>
            <span className="min-w-0"><span className="block text-[14px] text-slate-600">{t("class.after")}</span>{after.title}</span>
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        ) : null}
      </nav>
    </main>
  );
}
