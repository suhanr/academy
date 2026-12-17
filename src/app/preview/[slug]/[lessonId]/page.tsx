import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LessonPlayer } from "@/components/learn/LessonPlayer";
import { Icon } from "@/components/ui/Icon";
import { formatBdt } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { getCurrentUser } from "@/server/auth/guards";
import { isEnrolled } from "@/server/enrollment/service";
import { getPreviewLesson } from "@/server/study/preview";

// A free lesson anyone may watch: it must be flagged as a preview in the admin panel.
export const dynamic = "force-dynamic";
export const metadata = { title: "Free preview", robots: { index: false, follow: true } };

export default async function PreviewPage({ params }: { params: Promise<{ slug: string; lessonId: string }> }) {
  const { slug: rawSlug, lessonId } = await params;
  const slug = safeDecodeSlug(rawSlug);
  if (slug === null) notFound();
  const lesson = await getPreviewLesson(slug, lessonId);
  if (!lesson) notFound();

  const user = await getCurrentUser();
  // Students who already own the course watch it in the classroom, with progress saved.
  if (user && (user.role === "ADMIN" || (await isEnrolled(user.id, lesson.course.id)))) {
    redirect(`/learn/${encodeURIComponent(lesson.course.slug)}/${encodeURIComponent(lesson.id)}`);
  }

  const lang = await getLang();
  const t = getT(lang);
  const courseHref = `/courses/${encodeURIComponent(lesson.course.slug)}`;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-3.5 py-8 sm:px-6">
      <header className="space-y-2">
        <p className="flex items-center gap-1.5 text-sm text-slate-600">
          <Link href={courseHref} className="hover:text-brand-700 hover:underline">
            {lesson.course.title}
          </Link>
          <Icon name="chevronRight" className="h-3.5 w-3.5" />
          <span>{t("preview.badge")}</span>
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{lesson.title}</h1>
      </header>

      {lesson.video ? (
        <LessonPlayer
          src={`/api/stream/${encodeURIComponent(lesson.video.id)}/index.m3u8`}
          startAt={0}
          watermark={t("preview.badge")}
          labels={{ fullscreen: t("learn.fullscreen"), error: t("learn.videoError") }}
        />
      ) : lesson.description ? null : (
        <div className="flex aspect-video items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-600">
          {t("learn.noVideo")}
        </div>
      )}

      {lesson.description ? (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-800">{lesson.description}</p>
        </article>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50 p-6">
        <h2 className="text-lg font-bold text-brand-900">{t("preview.ctaTitle")}</h2>
        <p className="text-brand-900">{t("preview.ctaBody")}</p>
        <div className="flex flex-wrap gap-3">
          <Link href={courseHref} className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">
            {t("preview.viewCourse")} · {lesson.course.priceBdt === 0 ? t("course.free") : formatBdt(lesson.course.priceBdt, lang)}
          </Link>
          {user ? null : (
            <Link href="/register" className="inline-flex min-h-11 items-center rounded-xl border border-brand-300 bg-white px-5 font-semibold text-brand-800 hover:bg-brand-100">
              {t("nav.register")}
            </Link>
          )}
        </div>
      </section>

      {lesson.siblings.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">{t("preview.more")}</h2>
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {lesson.siblings.map((l) => (
              <li key={l.id}>
                <Link href={`/preview/${encodeURIComponent(lesson.course.slug)}/${encodeURIComponent(l.id)}`} className="flex min-h-12 items-center gap-3 px-5 py-3 text-sm hover:bg-slate-50">
                  <Icon name="play" className="h-3.5 w-3.5 text-brand-600" />
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
