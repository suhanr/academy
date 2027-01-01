import Link from "next/link";
import { slotSeats, slotStart } from "@/components/classes/SlotPicker";
import { Icon } from "@/components/ui/Icon";
import type { Lang, MessageKey } from "@/lib/i18n";
import { clockOf, DAY_MIN, dayName, inWeekOrder, WEEK } from "@/lib/schedule";
import type { PublicSlot } from "@/server/classes/slots";

// One sign for a day, Saturday to Friday as people here count the week.
const SIGNS: Record<Lang, string[]> = { bn: ["শ", "র", "সো", "ম", "বু", "বৃ", "শু"], en: ["S", "S", "M", "T", "W", "T", "F"] };

/** The open slots as cards: the whole card is the way in, and the week shows at a glance which days are taken up. */
export function SlotCards({ slots, lang, t }: { slots: PublicSlot[]; lang: Lang; t: (key: MessageKey) => string }) {
  return (
    <ul className={`mt-8 grid gap-3 tb:grid-cols-2 tb:gap-4 ${slots.length > 2 ? "dt:grid-cols-3" : ""}`}>
      {slots.map((s) => {
        const times = inWeekOrder(s.weekly);
        const days = [...new Set(times.map((w) => Math.floor(w / DAY_MIN)))];
        const same = new Set(times.map((w) => w % DAY_MIN)).size === 1;
        const free = s.seatsLeft > 0;
        const soft = `text-[16px] text-[#3f4654] ${free ? "transition-colors group-hover:text-white" : ""}`;
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-4">
              <span className={`min-w-0 break-words ${soft}`}>{s.name}</span>
              <span className={`shrink-0 text-[16px] font-medium ${free ? "text-brand-700 transition-colors group-hover:text-white" : "text-slate-600"}`}>{slotSeats(s, lang, t)}</span>
            </span>
            <span className="mt-3 block text-[26px] font-medium leading-snug">{days.map((d) => dayName(d, lang, "short")).join(lang === "bn" ? " ও " : " & ")}</span>
            <span className="block text-[20px] font-medium leading-snug">{same ? clockOf(times[0], lang) : times.map((w) => clockOf(w, lang)).join(", ")}</span>
            <span className="mt-4 grid grid-cols-7 gap-1" aria-hidden="true">
              {WEEK.map((d, i) => (
                <span key={d} className={`flex h-9 items-center justify-center text-[15px] ${days.includes(d) ? `bg-brand-600 font-medium text-white ${free ? "transition-colors group-hover:bg-white group-hover:text-brand-700" : ""}` : `bg-slate-950/5 text-slate-600 ${free ? "transition-colors group-hover:bg-white/15 group-hover:text-white" : ""}`}`}>{SIGNS[lang][i]}</span>
              ))}
            </span>
            <span className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-4">
              <span className={soft}>{slotStart(s, lang, t)}</span>
              {free ? (
                <span className="inline-flex items-center gap-2 text-[17px] font-medium text-brand-700 transition-colors group-hover:text-white">
                  {t("class.home.take")}
                  <Icon name="arrowRight" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              ) : null}
            </span>
          </>
        );
        const box = "flex h-full flex-col bg-white p-5 text-slate-950";
        return (
          <li key={s.id}>
            {free ? <Link href={`/admission?slot=${encodeURIComponent(s.id)}`} className={`group transition-colors hover:bg-brand-600 hover:text-white ${box}`}>{body}</Link> : <div className={box}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
