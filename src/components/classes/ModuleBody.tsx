import { ModuleTry } from "@/components/classes/try";
import { Icon } from "@/components/ui/Icon";
import type { CourseModule, Fact, ModuleKey } from "@/content/live-course";
import type { MessageKey } from "@/lib/i18n";

type T = (key: MessageKey) => string;
type Tone = "dark" | "light";

/** Real figures about the subject of a module, each with its source. */
function FactBars({ fact, tone }: { fact: Fact; tone: Tone }) {
  const dark = tone === "dark";
  const both = fact.bars.some((b) => b.side === -1);
  return (
    <figure className={`p-5 tb:p-6 ${dark ? "bg-white/8" : "bg-paper"}`}>
      <figcaption className="text-[19px] font-medium leading-snug">{fact.title}</figcaption>
      <ul className="mt-4 space-y-3.5">
        {fact.bars.map((b) => {
          const width = `${(b.value / fact.max) * (both ? 50 : 100)}%`;
          return (
            <li key={b.label}>
              <span className="flex justify-between gap-4 text-[16px] leading-snug">
                <span>{b.label}</span>
                <span className="whitespace-nowrap font-medium">{b.shown}</span>
              </span>
              <span aria-hidden="true" className={`relative mt-1.5 block h-3 ${dark ? "bg-white/10" : "bg-white"}`}>
                <span className={`absolute inset-y-0 ${b.side === -1 ? (dark ? "bg-white" : "bg-slate-600") : dark ? "bg-sky" : "bg-brand-600"}`} style={both ? (b.side === -1 ? { right: "50%", width } : { left: "50%", width }) : { left: 0, width }} />
                {both ? <span className={`absolute -inset-y-1 left-1/2 w-px ${dark ? "bg-white/70" : "bg-slate-950"}`} /> : null}
              </span>
            </li>
          );
        })}
      </ul>
      <p className={`mt-4 text-[16px] leading-normal ${dark ? "text-white/85" : "text-slate-700"}`}>{fact.note}</p>
      <a href={fact.href} target="_blank" rel="noopener noreferrer" className={`mt-1 inline-flex min-h-11 items-center text-[15px] leading-snug underline underline-offset-4 ${dark ? "text-sky" : "text-brand-700"}`}>{fact.source}</a>
    </figure>
  );
}

/** Everything a module shows when it is open: the question, the class, something to try and the figures. */
export function ModuleBody({ module: m, description, numbers, t, tone = "dark" }: { module: CourseModule; description: string; numbers: Partial<Record<ModuleKey, number>>; t: T; tone?: Tone }) {
  const dark = tone === "dark";
  const soft = dark ? "text-white/85" : "text-slate-700";
  const name = dark ? "text-sky" : "text-brand-700";
  return (
    // On a phone the thing to try comes right after the question; on a wide screen it stands beside the text.
    <div className="grid items-start gap-x-12 gap-y-8 dt:grid-cols-[5fr_7fr] dt:grid-rows-[auto_1fr]">
      <div className="min-w-0" lang="bn">
        <p className="text-[24px] font-medium leading-snug tb:text-[28px]">“{m.ask}”</p>
        {description ? <p className={`mt-4 whitespace-pre-line break-words text-[18px] leading-[1.65] ${soft}`}>{description}</p> : null}
      </div>
      <div className="min-w-0 space-y-5 dt:col-start-2 dt:row-span-2 dt:row-start-1">
        <ModuleTry k={m.key} numbers={numbers} />
        {m.fact ? <div lang="bn"><FactBars fact={m.fact} tone={tone} /></div> : null}
      </div>
      <div className="min-w-0 dt:col-start-1">
        <h5 className={`text-[17px] font-medium ${name}`}>{t("class.module.doing")}</h5>
        <ul className="mt-2 space-y-2.5" lang="bn">
          {m.doing.map((x) => (
            <li key={x} className="flex gap-3 text-[17px] leading-normal">
              <Icon name="check" className={`mt-1.5 h-4 w-4 ${name}`} />
              {x}
            </li>
          ))}
        </ul>
        <h5 className={`mt-6 text-[17px] font-medium ${name}`}>{t("class.module.take")}</h5>
        <p className="mt-1 text-[17px] leading-normal" lang="bn">{m.take}</p>
        <h5 className={`mt-6 text-[17px] font-medium ${name}`}>{t("class.module.tools")}</h5>
        <p className="mt-1 text-[17px] leading-normal" lang="bn">{m.tools}</p>
      </div>
    </div>
  );
}
