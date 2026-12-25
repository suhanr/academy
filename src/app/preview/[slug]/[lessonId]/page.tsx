import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { LessonPlayer } from "@/components/learn/LessonPlayer";
import { LessonText } from "@/components/learn/LessonText";
import { playerLabels } from "@/components/learn/player/labels";
import { Icon } from "@/components/ui/Icon";
import { formatBdt } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { getCurrentUser } from "@/server/auth/guards";
import { isEnrolled } from "@/server/enrollment/service";
import { getPreviewLesson } from "@/server/study/preview";

// A free lesson anyone may open: it must be flagged as a preview in the admin panel.
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string; lessonId: string }> };

const findLesson = cache(async (rawSlug: string, lessonId: string) => {
  const slug = safeDecodeSlug(rawSlug);
  return slug === null ? null : getPreviewLesson(slug, lessonId);
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, lessonId } = await params;
  const lesson = await findLesson(slug, lessonId);
  return { title: lesson?.title, robots: { index: false, follow: true } };
}

export default async function PreviewPage({ params }: Params) {
  const { slug, lessonId } = await params;
  const lesson = await findLesson(slug, lessonId);
  if (!lesson) notFound();

  const user = await getCurrentUser();
  const { course } = lesson;
  // Students who already have the course watch it in the classroom, with progress saved.
  if (user && (user.role === "ADMIN" || (await isEnrolled(user.id, course.id)))) {
    redirect(`/learn/${encodeURIComponent(course.slug)}/${encodeURIComponent(lesson.id)}`);
  }

  const lang = await getLang();
  const t = getT(lang);
  const courseHref = `/courses/${encodeURIComponent(course.slug)}`;
  const summary = lesson.description?.trim() ?? "";
  const text = lesson.body.trim() || summary;

  return (
    <main className="bg-ink text-white">
      <div className="px-page flex items-center justify-between gap-4 border-t border-white/10 py-3">
        <Link href={courseHref} className="flex min-h-11 min-w-0 items-center gap-2 text-[15px] leading-snug text-white/80 hover:text-white">
          <Icon name="arrowLeft" className="h-4 w-4" />
          <span className="line-clamp-2">{course.title}</span>
        </Link>
        <span className="shrink-0 bg-[#f5b301] px-3 py-1 text-[14px] font-medium text-slate-950">{t("video2.free")}</span>
      </div>

      <div className="px-page grid gap-6 pb-16 dt:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          {lesson.video ? (
            <LessonPlayer
              videoId={lesson.video.id}
              lessonId={lesson.id}
              title={lesson.title}
              lang={lang}
              durationSec={lesson.durationSec}
              startAt={0}
              watermark={`${t("brand.name")}, ${t("video2.free")}`}
              labels={playerLabels(t)}
            />
          ) : null}

          <div className={`${lesson.video ? "mt-7" : "mt-3 tb:mt-6"} flex flex-col gap-5 tb:flex-row tb:items-center tb:justify-between tb:gap-8`}>
            <h1 className="jost min-w-0 break-words text-[34px] font-medium! leading-[1.2]! tb:text-[44px]">{lesson.title}</h1>
            <Link href={courseHref} className="btn-gloss h-[52px] shrink-0">
              {t("video2.enrol")}
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          </div>

          {summary && summary !== text ? <p className="mt-5 max-w-[44rem] break-words text-[18px] leading-relaxed text-white/80">{summary}</p> : null}

          {text ? (
            <article className="mt-7 bg-paper px-5 py-7 text-slate-950 tb:px-10 tb:py-10">
              <LessonText source={text} promptLabel={t("video2.prompt")} />
            </article>
          ) : lesson.video ? null : (
            <p className="mt-7 bg-[#0a1832] px-5 py-7 text-[17px] text-white/85 tb:px-10">{t("video2.empty")}</p>
          )}

          {lesson.hasTask ? (
            <p className="flex items-start gap-3 bg-steel px-5 py-5 text-[17px] leading-relaxed text-white tb:px-10">
              <Icon name="lock" className="mt-1.5 h-4 w-4" />
              {t("video2.task")}
            </p>
          ) : null}
        </div>

        <aside className="space-y-6 self-start dt:sticky dt:top-24">
          <section className="bg-[#0a1832] p-5">
            <h2 className="text-[20px] font-medium">{t("video2.ctaTitle")}</h2>
            <p className="mt-2 text-[16px] leading-relaxed text-white/80">{t("video2.ctaBody")}</p>
            <p className="jost mt-4 text-[30px] font-medium! leading-none!">{course.priceBdt === 0 ? t("course.free") : formatBdt(course.priceBdt, lang)}</p>
            <Link href={courseHref} className="btn-light mt-4 w-full">
              {t("video2.enrol")}
            </Link>
          </section>

          {lesson.siblings.length > 0 ? (
            <nav aria-labelledby="free-lessons" className="bg-[#0a1832] pb-2">
              <h2 id="free-lessons" className="border-b border-white/10 px-5 py-4 text-[16px] font-medium">
                {t("video2.others")}
              </h2>
              <ul className="pt-1">
                {lesson.siblings.map((l) => (
                  <li key={l.id}>
                    <Link href={`/preview/${encodeURIComponent(course.slug)}/${encodeURIComponent(l.id)}`} className="flex min-h-12 items-center gap-3 px-5 py-2 text-[15px] leading-snug text-white/80 hover:bg-white/5 hover:text-white">
                      <Icon name={l.hasVideo ? "play" : "book"} className="h-4 w-4" />
                      {l.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
