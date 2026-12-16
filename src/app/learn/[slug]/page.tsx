import { notFound, redirect } from "next/navigation";
import { getLang, getT } from "@/lib/i18n";
import { safeDecodeSlug } from "@/lib/slug";
import { requireUser } from "@/server/auth/guards";
import { getLearnCourse, resumeLessonId } from "@/server/learning/queries";

export const dynamic = "force-dynamic";

/** Course home: jumps to the first unfinished lesson. */
export default async function LearnIndexPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  const slug = safeDecodeSlug((await params).slug);
  if (slug === null) notFound();
  const course = await getLearnCourse(user, slug);
  if (!course) notFound();
  const lessonId = resumeLessonId(course);
  if (lessonId) redirect(`/learn/${encodeURIComponent(course.slug)}/${encodeURIComponent(lessonId)}`);
  const t = getT(await getLang());
  return <p className="text-slate-700">{t("learn.noLessons")}</p>;
}
