import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatClock, formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { Phase } from "@/server/classes/student";

export type RowMeeting = { id: string; title: string; number: number | null; startsAt: Date; cancelled: boolean; phase: Phase; attended?: boolean };

/** One dated class in a list: the day on the left, like a page of a calendar. `state` replaces what a student reads at the end. */
export function MeetingRow({ meeting: m, lang, t, href, state }: { meeting: RowMeeting; lang: Lang; t: (key: MessageKey) => string; href: string; state?: string }) {
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-US", { ...o, timeZone: "Asia/Dhaka" }).format(m.startsAt);
  const own: [string, string] | null = m.cancelled
    ? [t("class.state.cancelled"), "text-red-800"]
    : m.phase === "open"
      ? [t("class.state.open"), "text-emerald-800"]
      : m.phase === "over"
        ? m.attended
          ? [t("class.state.present"), "text-emerald-800"]
          : [t("class.state.held"), "text-slate-600"]
        : null;
  const end = state !== undefined ? [state, m.cancelled ? "text-red-800" : "text-slate-700"] : own;
  return (
    <li className="border-t border-slate-200">
      <Link href={href} className="flex items-center gap-4 py-3.5 transition-colors hover:bg-paper tb:gap-5 tb:px-2">
        <span className={`w-14 shrink-0 py-1.5 text-center ${m.phase === "over" || m.cancelled ? "bg-paper text-slate-700" : "bg-brand-600 text-white"}`}>
          <span className="jost block text-[24px] leading-none!">{part({ day: "numeric" })}</span>
          <span className="text-[13px] leading-tight">{part({ month: "short" })}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block break-words text-[17px] font-medium leading-snug ${m.cancelled ? "line-through" : ""}`}>{m.title}</span>
          <span className="mt-0.5 block text-[15px] text-slate-600">
            {m.number ? `${fill(t("class.number"), { n: formatNumber(m.number, lang) })}, ` : ""}
            {part({ weekday: "long" })}, {formatClock(m.startsAt, lang)}
          </span>
          {end ? <span className={`block text-[15px] font-medium sm:hidden ${end[1]}`}>{end[0]}</span> : null}
        </span>
        {end ? <span className={`hidden shrink-0 text-[16px] font-medium sm:block ${end[1]}`}>{end[0]}</span> : null}
        <Icon name="chevronRight" className="h-4 w-4 text-slate-500" />
      </Link>
    </li>
  );
}
