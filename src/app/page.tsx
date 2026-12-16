import Link from "next/link";
import { CourseCardView } from "@/components/CourseCardView";
import { getLang, getT } from "@/lib/i18n";
import { listPublishedCourses } from "@/server/courses/catalog";

const FEATURED_COUNT = 6;

export default async function HomePage() {
  const lang = await getLang();
  const t = getT(lang);
  const courses = (await listPublishedCourses()).slice(0, FEATURED_COUNT);
  const steps = [
    { title: t("home.how.step1.title"), body: t("home.how.step1.body") },
    { title: t("home.how.step2.title"), body: t("home.how.step2.body") },
    { title: t("home.how.step3.title"), body: t("home.how.step3.body") },
  ];

  return (
    <main>
      <section className="bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 text-white">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:py-24">
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">{t("brand.name")}</h1>
          <p className="mt-5 max-w-2xl text-lg text-indigo-100 sm:text-xl">{t("home.tagline")}</p>
          <Link
            href="/courses"
            className="mt-8 inline-block rounded-lg bg-white px-6 py-3 font-semibold text-indigo-700 shadow hover:bg-indigo-50"
          >
            {t("home.browse")}
          </Link>
        </div>
      </section>

      <section aria-labelledby="how-title" className="mx-auto max-w-5xl px-4 py-10">
        <h2 id="how-title" className="text-2xl font-bold">
          {t("home.how.title")}
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-indigo-700">{s.title}</h3>
              <p className="mt-2 text-sm text-slate-700">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="featured-title" className="mx-auto max-w-5xl px-4 pb-14">
        <h2 id="featured-title" className="text-2xl font-bold">
          {t("home.featured.title")}
        </h2>
        {courses.length === 0 ? (
          <p className="mt-4 text-slate-700">{t("course.noCourses")}</p>
        ) : (
          <>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <CourseCardView key={c.id} course={c} lang={lang} t={t} />
              ))}
            </ul>
            <p className="mt-6">
              <Link href="/courses" className="font-medium text-indigo-700 underline">
                {t("home.viewAll")}
              </Link>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
