import { formatDay, formatNumber } from "@/lib/format";
import { fill } from "@/lib/fill";
import type { Lang, MessageKey } from "@/lib/i18n";
import { describeWeekly } from "@/lib/schedule";
import type { PublicSlot } from "@/server/classes/slots";

type T = (key: MessageKey) => string;

/** When a slot begins: the next class of one that is running, the first class of one that is not. */
export function slotStart(slot: PublicSlot, lang: Lang, t: T, now: Date = new Date()): string {
  if (!slot.first) return "";
  if (slot.held === 0 && slot.first <= now) return t("class.slot.justBegun");
  if (slot.held > 0) return fill(t("class.slot.running"), { n: formatNumber(slot.held, lang) });
  return fill(t("class.slot.starts"), { date: formatDay(slot.first, lang) });
}
export const slotSeats = (slot: PublicSlot, lang: Lang, t: T): string => (slot.seatsLeft > 0 ? fill(t("class.slot.left"), { n: formatNumber(slot.seatsLeft, lang) }) : t("class.slot.full"));

/** The slots as large radio buttons. A full one is shown, but cannot be taken. */
export function SlotPicker({ slots, chosen, lang, t, name = "slot" }: { slots: PublicSlot[]; chosen?: string; lang: Lang; t: T; name?: string }) {
  const free = (s: PublicSlot) => s.seatsLeft > 0 || s.id === chosen;
  const first = slots.find((s) => s.id === chosen && free(s)) ?? (slots.filter(free).length === 1 ? slots.find(free) : undefined);
  return (
    <div className="space-y-3">
      {slots.map((s) => (
        <label key={s.id} className={`flex items-start gap-4 border p-4 transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500 ${free(s) ? "cursor-pointer border-slate-950/20 hover:border-slate-950/50" : "border-slate-950/10 text-slate-600"}`}>
          <input type="radio" name={name} value={s.id} required defaultChecked={s.id === first?.id} disabled={!free(s)} className="mt-1.5 h-5 w-5 shrink-0 accent-brand-600" />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="text-[19px] font-medium leading-snug">{describeWeekly(s.weekly, lang)}</span>
              <span className={`text-[16px] font-medium ${s.seatsLeft > 0 ? "text-brand-700" : "text-slate-600"}`}>{slotSeats(s, lang, t)}</span>
            </span>
            <span className="mt-1 block text-[16px] leading-snug text-[#3f4654]">
              {s.name}
              {s.first ? <span className="block">{slotStart(s, lang, t)}</span> : null}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}
