import { CourseCardView } from "@/components/CourseCardView";
import { getLang, getT } from "@/lib/i18n";
import { listPublishedCourses } from "@/server/courses/catalog";

export default async function CoursesPage() {
  const lang = await getLang();
  const t = getT(lang);
  const courses = await listPublishedCourses();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-bold">{t("courses.title")}</h1>
      <p className="mt-2 text-slate-700">{t("courses.intro")}</p>
      {courses.length === 0 ? (
        <p className="mt-8 text-slate-700">{t("course.noCourses")}</p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <CourseCardView key={c.id} course={c} lang={lang} t={t} />
          ))}
        </ul>
      )}
    </main>
  );
}
