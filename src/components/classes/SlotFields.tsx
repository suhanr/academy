import { AdminField } from "@/components/admin/AdminField";
import { formatNumber } from "@/lib/format";
import { fill } from "@/lib/fill";
import type { Lang, MessageKey } from "@/lib/i18n";
import { DAY_MIN, dayName, inWeekOrder, WEEK } from "@/lib/schedule";

type Values = { name: string; weekly: number[]; startsOn: Date; durationMin: number; seats: number; meetingUrl: string; open: boolean };
const two = (v: number) => String(v).padStart(2, "0");

/** The form of a slot. Up to four classes a week; most slots fill in two. */
export function SlotFields({ slot, lang, t }: { slot?: Values; lang: Lang; t: (key: MessageKey) => string }) {
  const times = inWeekOrder(slot?.weekly ?? []);
  const days = [{ value: "", label: t("class.adm.noDay") }, ...WEEK.map((d) => ({ value: String(d), label: dayName(d, lang) }))];
  return (
    <>
      <AdminField id="s-name" name="name" label={t("class.adm.slotName")} hint={t("class.adm.slotNameHint")} defaultValue={slot?.name} required maxLength={100} />
      <fieldset className="space-y-3">
        <legend className="mb-1 text-[16px] font-medium">{t("class.adm.weekly")}</legend>
        {[0, 1, 2, 3].map((i) => {
          const w = times[i];
          const row = (
            <div key={i} className="grid grid-cols-2 gap-3">
              <AdminField id={`s-day${i}`} name={`day${i + 1}`} label={fill(t("class.adm.dayN"), { n: formatNumber(i + 1, lang) })} kind="select" options={days} defaultValue={w === undefined ? "" : String(Math.floor(w / DAY_MIN))} />
              <AdminField id={`s-time${i}`} name={`time${i + 1}`} label={t("class.adm.time")} kind="time" defaultValue={w === undefined ? (slot ? "" : i < 2 ? "21:00" : "") : `${two(Math.floor((w % DAY_MIN) / 60))}:${two(w % 60)}`} />
            </div>
          );
          return i === 2 ? (
            <details key="more" open={times.length > 2}>
              <summary className="flex min-h-11 items-center text-[16px] font-medium text-brand-700">{t("class.adm.moreDays")}</summary>
              <div className="space-y-3">
                {row}
                <div className="grid grid-cols-2 gap-3">
                  <AdminField id="s-day3" name="day4" label={fill(t("class.adm.dayN"), { n: formatNumber(4, lang) })} kind="select" options={days} defaultValue={times[3] === undefined ? "" : String(Math.floor(times[3] / DAY_MIN))} />
                  <AdminField id="s-time3" name="time4" label={t("class.adm.time")} kind="time" defaultValue={times[3] === undefined ? "" : `${two(Math.floor((times[3] % DAY_MIN) / 60))}:${two(times[3] % 60)}`} />
                </div>
              </div>
            </details>
          ) : i === 3 ? null : (
            row
          );
        })}
      </fieldset>
      <AdminField id="s-start" name="startsOn" label={t("class.adm.startsOn")} kind="date" defaultValue={slot?.startsOn.toISOString().slice(0, 10)} required />
      <div className="grid grid-cols-2 gap-3">
        <AdminField id="s-min" name="durationMin" label={t("class.adm.minutes")} kind="number" defaultValue={slot?.durationMin ?? 60} required maxLength={3} />
        <AdminField id="s-seats" name="seats" label={t("class.adm.seats")} kind="number" defaultValue={slot?.seats ?? 30} required maxLength={4} />
      </div>
      <p className="text-[15px] leading-relaxed text-slate-600">{t("class.adm.meetLimits")}</p>
      <AdminField id="s-url" name="meetingUrl" label={t("class.adm.meetUrl")} hint={t("class.adm.meetUrlHint")} kind="url" defaultValue={slot?.meetingUrl} maxLength={2048} />
      <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[17px]">
        <input type="checkbox" name="open" value="1" defaultChecked={slot?.open ?? true} className="h-5 w-5 min-h-0! accent-brand-600" />
        {t("class.adm.openSlot")}
      </label>
    </>
  );
}
