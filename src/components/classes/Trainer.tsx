import { TeacherArt } from "@/components/art/TeacherArt";
import { Icon } from "@/components/ui/Icon";
import { TRAINER } from "@/content/trainer";
import { fill } from "@/lib/fill";
import type { Lang, MessageKey } from "@/lib/i18n";

type Person = { instructorName: string; instructorTitle: string; instructorBio: string; instructorImage: string };

/** The trainer introduces themselves: a portrait with a greeting on it, a few lines, and where to find them. */
export function Trainer({ person, lang, t }: { person: Person; lang: Lang; t: (key: MessageKey) => string }) {
  const known = person.instructorName.trim() === TRAINER.name ? TRAINER : null;
  const image = person.instructorImage.startsWith("/media/") ? person.instructorImage : known?.photo;
  const links = known ? ([["class.trainer.website", known.website, "globe"], ["class.trainer.facebook", known.facebook, "users"]] as const) : [];
  return (
    <div className="mt-6 grid bg-[#172033] text-white tb:grid-cols-[2fr_3fr]">
      <div className="relative aspect-[0.9] overflow-hidden bg-brand-600 tb:aspect-auto tb:min-h-[420px]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={person.instructorName} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
        ) : (
          <TeacherArt initial={person.instructorName.trim().charAt(0)} />
        )}
        {known ? <p className="absolute bottom-0 left-0 bg-brand-600 px-5 py-3 text-[22px] font-medium leading-snug tb:text-[26px]">{fill(t("class.trainer.hi"), { name: known.nick[lang] })}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col justify-center p-6 tb:p-10 dt:p-14">
        <h2 id="teacher-title" className="jost break-words text-[42px] leading-[1.2]! tb:text-[52px] dt:text-[72px]">{person.instructorName}</h2>
        {person.instructorTitle ? <p className="mt-2 text-[18px] font-medium leading-snug text-sky tb:text-[20px]">{person.instructorTitle}</p> : null}
        {person.instructorBio ? <p className="mt-5 max-w-xl whitespace-pre-line break-words text-[18px] leading-[1.65] text-white/85">{person.instructorBio}</p> : null}
        {known ? (
          <>
            <h3 className="mt-7 text-[18px] font-medium">{t("class.trainer.built")}</h3>
            <ul className="mt-3 grid gap-2 dt:grid-cols-2">
              {known.built.map((b) => (
                <li key={b.href}>
                  <a href={b.href} target="_blank" rel="noopener noreferrer" className="group flex h-full min-h-[72px] items-center justify-between gap-4 bg-white/8 px-4 py-3 transition-colors hover:bg-brand-600">
                    <span className="min-w-0">
                      <span className="block text-[19px] font-medium leading-snug">{b.name}</span>
                      <span className="block text-[16px] leading-snug text-white/85">{t(b.about)}</span>
                    </span>
                    <Icon name="arrowRight" className="h-5 w-5 shrink-0 -rotate-45 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {links.length ? (
          <ul className="mt-7 flex flex-wrap gap-2">
            {links.map(([label, href, icon]) => (
              <li key={href}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2.5 bg-white px-5 text-[17px] font-medium text-slate-950 transition-colors hover:bg-brand-600 hover:text-white">
                  <Icon name={icon} className="h-5 w-5" />
                  {t(label)}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
