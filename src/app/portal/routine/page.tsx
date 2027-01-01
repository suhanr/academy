import type { Metadata } from "next";
import { MeetingRow } from "@/components/classes/MeetingRow";
import { Empty, PageHead, Panel } from "@/components/portal/Shell";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { describeWeekly } from "@/lib/schedule";
import { requireUser } from "@/server/auth/guards";
import { getPortal, type Meeting } from "@/server/classes/student";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.nav.routine") };
}

export default async function RoutinePage() {
  const user = await requireUser();
  const lang = await getLang();
  const t = getT(lang);
  const { slot, meetings } = await getPortal(user.id);
  if (!slot) return <main><Empty>{t("class.home.none")}</Empty></main>;

  // Neighbours of one module stand together under its name; classes outside the outline stand where they fall.
  const groups: { title: string | null; list: Meeting[] }[] = [];
  for (const m of meetings) {
    const last = groups.at(-1);
    if (last && last.title === m.module) last.list.push(m);
    else groups.push({ title: m.module, list: [m] });
  }
  const done = meetings.filter((m) => m.phase === "over" && !m.cancelled).length;
  return (
    <main className="space-y-5">
      <PageHead title={t("class.nav.routine")} intro={describeWeekly(slot.weekly, lang)}>
        <p className="text-[16px] text-slate-700">{fill(t("class.routine.done"), { a: formatNumber(done, lang), b: formatNumber(meetings.filter((m) => !m.cancelled).length, lang) })}</p>
      </PageHead>
      {groups.map((g) => (
        <Panel key={g.list[0].id} title={g.title ?? t("class.extra")}>
          <ul className="border-b border-slate-200">
            {g.list.map((m) => <MeetingRow key={m.id} meeting={m} lang={lang} t={t} href={`/portal/class/${encodeURIComponent(m.id)}`} />)}
          </ul>
        </Panel>
      ))}
    </main>
  );
}
