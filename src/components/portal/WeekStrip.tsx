import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import type { DayTotal } from "@/server/portal/time";

/** The last seven days as seven squares: a filled one is a day with study. */
export async function WeekStrip({ week, streak }: { week: DayTotal[]; streak: number }) {
  const lang = await getLang();
  const t = getT(lang);
  const n = (v: number) => formatNumber(v, lang);
  const day = (length: "narrow" | "long", d: Date) => new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-US", { weekday: length, timeZone: "UTC" }).format(d);
  const learned = week.filter((d) => d.seconds > 0).length;
  return (
    <div className="border border-white/10 p-3.5">
      <p className="text-[15px] leading-snug text-white/80">
        {learned === 0 ? t("portal2.week.none") : t("portal2.week.days").replace("{n}", n(learned))}
        {streak > 1 ? <span className="block text-white">{t("portal2.week.streak").replace("{n}", n(streak))}</span> : null}
      </p>
      <ul className="mt-3 grid grid-cols-7 gap-1.5">
        {week.map((d, i) => (
          <li key={d.day.toISOString()} className="min-w-0 text-center">
            <span className={`block h-6 ${d.seconds > 0 ? "bg-brand-500" : "bg-white/10"} ${i === 6 ? "outline-1 outline-offset-2 outline-white/50" : ""}`} />
            <span aria-hidden="true" className="mt-1.5 block text-[13px] leading-none text-white/60">{day("narrow", d.day)}</span>
            <span className="sr-only">
              {day("long", d.day)}: {t(d.seconds > 0 ? "portal2.week.yes" : "portal2.week.no")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
