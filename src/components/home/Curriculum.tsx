import Link from "next/link";
import { Head, TitleRow } from "@/components/home/Section";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { LessonBlockKind } from "@/lib/lesson-blocks";
import { formatDuration, formatNumber } from "@/lib/format";
import type { Lang, MessageKey } from "@/lib/i18n";
import type { CourseOutline } from "@/server/home/outline";

const KIND_ICON: Record<LessonBlockKind, IconName> = { VIDEO: "play", TEXT: "file", QUIZ: "quiz", PRACTICE: "target", FILE: "layers", LIVE: "calendar" };

export const previewHref = (slug: string, lessonId: string) => `/preview/${encodeURIComponent(slug)}/${encodeURIComponent(lessonId)}`;

export function outlineSize(outline: CourseOutline, lang: Lang, t: (key: MessageKey) => string): string {
  return t("public.outline.size").replace("{m}", formatNumber(outline.modules.length, lang)).replace("{l}", formatNumber(outline.lessonCount, lang));
}

/**
 * The course's modules as big rows; a row opens in place and shows its lessons. Free lessons are
 * links, the rest carry a lock. Plain <details>, so it needs no script and find-in-page opens it.
 */
export function Curriculum({
  index,
  outline,
  slug,
  lead,
  owned = false,
  lang,
  t,
}: {
  index: string;
  outline: CourseOutline;
  slug: string;
  lead: string;
  /** The visitor is in the course: nothing is locked for them here. */
  owned?: boolean;
  lang: Lang;
  t: (key: MessageKey) => string;
}) {
  const n2 = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2 });
  const n = (v: number) => formatNumber(v, lang);
  return (
    <section aria-labelledby="curriculum-title" className="px-page pb-28">
      <Head index={index} title={t("home.sec.curriculum")} note={outlineSize(outline, lang, t)} />
      <TitleRow id="curriculum-title" title={t("home.curriculum.title")} lead={lead} />
      <ol className="mt-14 border-b border-white/16">
        {outline.modules.map((m, k) => {
          const free = m.lessons.filter((l) => l.free).length;
          return (
            <li key={m.id} className="border-t border-white/16">
              <details className="acc" name="curriculum">
                <summary className="c-row relative flex items-center gap-4 py-5 tb:px-5">
                  <span className="label w-9 shrink-0 text-white/70 tb:w-[110px]">
                    <span className="hidden tb:inline">MOD\</span>
                    {n2.format(k + 1)}
                  </span>
                  <h3 className="c-title jost min-w-0 flex-1 text-[24px] leading-[1.25]! tb:text-[38px] dt:text-[48px]">{m.title}</h3>
                  {free > 0 ? (
                    <span className="shrink-0 bg-brand-600 px-2.5 py-1 text-[14px] font-medium">{free === m.lessons.length ? t("public.outline.free") : t("public.outline.freeSome").replace("{n}", n(free))}</span>
                  ) : null}
                  <span className="label hidden w-[150px] shrink-0 text-right text-white/70 tb:block">{m.subtitle || `${n(m.lessons.length)} ${t("home.curriculum.lessons")}`}</span>
                  <span aria-hidden="true" className="plus grid h-9 w-9 shrink-0 place-items-center bg-white/12 transition-transform duration-300">
                    <Icon name="plus" className="h-4 w-4" />
                  </span>
                </summary>
                <ul className="pb-2">
                  {m.lessons.map((l) => {
                    const row = "flex min-h-[52px] items-center gap-4 border-t border-white/10 py-3 pl-13 text-[17px] leading-snug text-white/85 tb:pl-[146px] tb:pr-5";
                    const body = (
                      <>
                        <Icon name={KIND_ICON[l.kind]} className="h-4 w-4 text-sky" />
                        <span className="min-w-0 flex-1">{l.title}</span>
                        {l.durationSec ? <span className="label hidden text-white/60 tb:inline">{formatDuration(l.durationSec, lang)}</span> : null}
                      </>
                    );
                    return (
                      <li key={l.id}>
                        {l.free ? (
                          <Link href={previewHref(slug, l.id)} className={`${row} transition-colors hover:bg-white/8 hover:text-white`}>
                            {body}
                            <span className="font-medium text-sky">{t("public.outline.watch")}</span>
                          </Link>
                        ) : (
                          <div className={row}>
                            {body}
                            {owned ? null : <Icon name="lock" className="h-4 w-4 text-white/45" label={t("public.outline.locked")} />}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
