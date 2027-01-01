import Link from "next/link";
import { JoinClass } from "@/components/classes/JoinClass";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { CLOSES_MS, endOf, OPENS_MS, type Meeting } from "@/server/classes/student";
import { friendlyTime } from "@/server/portal/when";

/** The next class, large: what it is, when, and the way in. On the page of the class itself `linked` is off. */
export async function NextClass({ meeting: m, hasLink, linked = true }: { meeting: Meeting; hasLink: boolean; linked?: boolean }) {
  const lang = await getLang();
  const t = getT(lang);
  const n = (v: number) => formatNumber(v, lang);
  const Title = linked ? "h2" : "h1";
  const now = new Date();
  return (
    <section aria-labelledby="next-title" className="grid gap-7 bg-ink p-6 text-white tb:p-8 xl:grid-cols-[3fr_2fr] xl:items-end xl:gap-10">
      <div className="min-w-0">
        <p className="label text-sky">
          {linked ? t("class.next") : null}
          {linked && m.number ? " / " : null}
          {m.number ? fill(t("class.number"), { n: n(m.number) }) : null}
        </p>
        <Title id="next-title" className="jost mt-3 break-words text-[32px] leading-[1.25]! tb:text-[42px]">{m.title}</Title>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[18px] font-medium">
          <span className="inline-flex items-center gap-2">
            <Icon name="calendar" className="h-4 w-4 text-sky" />
            {friendlyTime(m.startsAt, lang, now)}
          </span>
          <span className="inline-flex items-center gap-2 font-normal text-white/80">
            <Icon name="clock" className="h-4 w-4 text-sky" />
            {fill(t("class.minutes"), { n: n(m.durationMin) })}
          </span>
        </p>
        {linked ? (
          <Link href={`/portal/class/${encodeURIComponent(m.id)}`} className="mt-4 inline-flex min-h-11 items-center gap-2 text-[17px] font-medium text-sky underline-offset-4 hover:underline">
            {t("class.open")}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        ) : null}
      </div>
      {hasLink ? (
        <JoinClass
          key={m.id}
          id={m.id}
          now={now.getTime()}
          startsAt={m.startsAt.getTime()}
          opensAt={m.startsAt.getTime() - OPENS_MS}
          closesAt={endOf(m) + CLOSES_MS}
          lang={lang}
          text={{
            enter: t("class.enter"), opens: fill(t("class.opens"), { n: n(OPENS_MS / 60_000) }), live: t("class.liveNow"), left: t("class.left"), newTab: t("class.newTab"),
            day: t("class.unit.day"), hour: t("class.unit.hour"), minute: t("class.unit.minute"), second: t("class.unit.second"),
          }}
        />
      ) : (
        <p className="border border-white/20 px-5 py-4 text-[16px] leading-relaxed text-white/85">{t("class.noLink")}</p>
      )}
    </section>
  );
}
