import { ModuleBody } from "@/components/classes/ModuleBody";
import { Steps } from "@/components/classes/Steps";
import { Icon } from "@/components/ui/Icon";
import { moduleByKey, type ModuleKey } from "@/content/live-course";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { LiveModule } from "@/server/classes/course";

/** Where each class with something to show stands in the outline now: the owner may have moved it. */
export const numbersOf = (modules: LiveModule[]): Partial<Record<ModuleKey, number>> => Object.fromEntries(modules.flatMap((m) => m.topics.filter((x) => x.key).map((x) => [x.key, x.number])));

/** The outline stage by stage, one row for each class. A row opens in place and shows what the class is about, with something to try. */
export function Syllabus({ modules, lang, t }: { modules: LiveModule[]; lang: Lang; t: (key: MessageKey) => string }) {
  const stages = modules.filter((m) => m.topics.length > 0);
  const numbers = numbersOf(stages);
  const n = (v: number) => formatNumber(v, lang);
  return (
    <>
      <Steps
        label={t("class.site.syllabus")}
        hint={t("class.module.hint")}
        steps={stages.flatMap((m, i) => m.topics.map((x) => ({ id: `module-${x.number}`, number: n(x.number), title: x.title, stage: i })))}
        stages={stages.map((m) => ({ title: m.title, subtitle: m.subtitle || m.title, count: m.topics.length }))}
      />
      {stages.map((m) => (
        <section key={m.id} className="mt-16 tb:mt-20">
          <h3 className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="jost text-[32px] leading-[1.25]! tb:text-[44px]">{m.title}</span>
            {m.subtitle ? <span className="text-[18px] font-medium text-sky">{m.subtitle}</span> : null}
          </h3>
          <ol className="mt-5 border-b border-white/16">
            {m.topics.map((x) => {
              const more = moduleByKey(x.key);
              return (
                <li key={x.id} id={`module-${x.number}`} className="scroll-mt-20 border-t border-white/16">
                  <details className="acc" name="syllabus" open={x.number === 1}>
                    <summary className="c-row flex items-center gap-4 py-5 tb:gap-6">
                      <span className="w-8 shrink-0 text-[20px] font-medium text-sky tb:w-14 tb:text-[24px]" aria-label={fill(t("class.module.number"), { n: n(x.number) })}>{n(x.number)}</span>
                      <h4 className="c-title min-w-0 flex-1 break-words text-[21px] font-medium leading-snug tb:text-[28px]">{x.title}</h4>
                      <span aria-hidden="true" className="plus grid h-9 w-9 shrink-0 place-items-center bg-white/12 transition-transform duration-300">
                        <Icon name="plus" className="h-4 w-4" />
                      </span>
                    </summary>
                    <div className="pb-12 pt-3 tb:pl-20">
                      {more ? <ModuleBody module={more} description={x.description} numbers={numbers} t={t} /> : x.description ? <p className="max-w-3xl whitespace-pre-line break-words text-[18px] leading-[1.65] text-white/85">{x.description}</p> : null}
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}
