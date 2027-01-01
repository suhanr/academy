import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { LiveModule } from "@/server/classes/course";

/** The outline as big rows; a row opens in place and shows what each class is about. */
export function Syllabus({ modules, lang, t }: { modules: LiveModule[]; lang: Lang; t: (key: MessageKey) => string }) {
  const n2 = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2 });
  return (
    <ol className="mt-14 border-b border-white/16">
      {modules
        .filter((m) => m.topics.length > 0)
        .map((m, k) => (
          <li key={m.id} className="border-t border-white/16">
            <details className="acc" name="syllabus" open={k === 0}>
              <summary className="c-row relative flex items-center gap-4 py-5 tb:px-5">
                <span className="label w-9 shrink-0 text-white/70 tb:w-[110px]">{n2.format(k + 1)}</span>
                <h3 className="c-title jost min-w-0 flex-1 text-[24px] leading-[1.25]! tb:text-[38px] dt:text-[48px]">{m.title}</h3>
                <span className="label hidden w-[170px] shrink-0 text-right text-white/70 tb:block">{m.subtitle}</span>
                <span aria-hidden="true" className="plus grid h-9 w-9 shrink-0 place-items-center bg-white/12 transition-transform duration-300">
                  <Icon name="plus" className="h-4 w-4" />
                </span>
              </summary>
              <ul className="pb-2">
                {m.topics.map((x) => (
                  <li key={x.id} className="border-t border-white/10 py-5 pl-13 tb:grid tb:grid-cols-[2fr_3fr] tb:gap-8 tb:pl-[146px] tb:pr-5">
                    <div>
                      <p className="label text-sky">{fill(t("class.number"), { n: formatNumber(x.number, lang) })}</p>
                      <h4 className="mt-1.5 text-[19px] font-medium leading-snug">{x.title}</h4>
                    </div>
                    {x.description ? <p className="mt-2 whitespace-pre-line text-[17px] leading-[1.6] text-white/75 tb:mt-0">{x.description}</p> : null}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
    </ol>
  );
}
