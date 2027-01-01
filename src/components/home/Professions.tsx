import { ProfessionArt } from "@/components/art/ProfessionArt";
import { DragRail } from "@/components/home/DragRail";
import { Head, TitleRow } from "@/components/home/Section";
import type { MessageKey } from "@/lib/i18n";

// Codes for the profession cards, in the style of a course catalogue.
const PROFESSIONS = ["STU\\101", "JOB\\102", "GOV\\103", "BNK\\104", "BCS\\105", "MED\\106", "RES\\107", "ENT\\108"] as const;

/** A rail of eight professions, each with one job of its own for the AI. */
export function Professions({ index, note, lead, t }: { index: string; note?: string; lead: string; t: (key: MessageKey) => string }) {
  return (
    <section aria-labelledby="who-title" className="py-28">
      <div className="px-page">
        <Head index={index} title={t("home.sec.who")} note={note} />
        <TitleRow id="who-title" title={t("home.who.title")} lead={lead} />
      </div>
      <DragRail label={t("home.who.title")} className="mt-12 px-page">
        <ul className="flex w-max gap-5 pr-5">
          {PROFESSIONS.map((code, k) => (
            <li key={code} className="w-[270px] tb:w-[340px]">
              <div className={`relative flex aspect-[0.8] flex-col justify-between overflow-hidden rounded-[20px] p-6 ${k % 3 === 0 ? "bg-brand-600" : k % 3 === 1 ? "bg-steel" : "bg-[#172033]"}`}>
                <span aria-hidden="true" className="label absolute right-5 top-5 text-white/40">{code}</span>
                <ProfessionArt index={k} className="-mx-2 mt-4 w-[calc(100%+1rem)]" />
                <span className="block bg-white p-4 text-[15px] leading-snug text-slate-950 shadow-[0_20px_40px_rgba(1,9,22,.3)]">
                  <span className="label mb-2 block text-brand-600">{t("home.hero.promptLabel")}</span>
                  {t(`home.who.${k + 1}.task` as MessageKey)}
                </span>
              </div>
              <h3 className="jost mt-5 text-[28px] leading-[1.15]!">{t(`home.who.${k + 1}` as MessageKey)}</h3>
            </li>
          ))}
        </ul>
      </DragRail>
    </section>
  );
}
