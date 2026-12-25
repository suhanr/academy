import { HeroMotion } from "@/components/art/HeroMotion";
import { TeacherArt } from "@/components/art/TeacherArt";
import { Head } from "@/components/home/Section";
import type { MessageKey } from "@/lib/i18n";
import type { CourseDetail } from "@/server/courses/catalog";

/** The trainer with their own photo (or a drawn stand-in), and next to it the certificate the course ends with. */
export function Teacher({ index, course, t }: { index: string; course: CourseDetail; t: (key: MessageKey) => string }) {
  const photo = course.instructorImage.startsWith("/media/") ? course.instructorImage : null;
  return (
    <section aria-labelledby="teacher-title" className="px-page pb-28">
      <Head index={index} title={t("home.sec.instructor")} />
      <div className="mt-10 grid gap-5 tb:grid-cols-2 dt:grid-cols-[3fr_5fr_4fr]">
        <div className="relative aspect-[0.8] overflow-hidden rounded-[20px] bg-brand-600">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={course.instructorName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <TeacherArt initial={course.instructorName.trim().charAt(0)} />
          )}
        </div>
        <div className="flex min-w-0 flex-col justify-end gap-5 dt:px-6">
          <p className="label text-sky">{course.instructorTitle || t("home.sec.instructor")}</p>
          <h2 id="teacher-title" className="jost break-words text-[44px] dt:text-[64px]">
            {course.instructorName}
          </h2>
          {course.instructorBio ? <p className="max-w-xl whitespace-pre-line break-words text-[17px] leading-[1.6] text-white/75">{course.instructorBio}</p> : null}
        </div>
        <div className="relative min-h-[380px] overflow-hidden rounded-[20px] bg-brand-600 tb:col-span-2 dt:col-span-1">
          <div className="absolute inset-0 flex items-center justify-center p-7">
            <HeroMotion mini />
            <div className="m-float relative w-full max-w-sm">
              <div className="rotate-[-3deg] bg-white p-6 text-slate-950 shadow-[0_30px_60px_rgba(1,9,22,.35)]">
                <div className="flex items-center justify-between">
                  <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center bg-[rgb(114,114,114)] font-[family-name:var(--font-display)] text-xl text-white">\</span>
                  <span className="label text-[#3f4654]">{t("public.teacher.cert")}</span>
                </div>
                <p className="jost mt-8 text-[28px] leading-[1.2]!">{course.title}</p>
                <p className="mt-5 border-t border-[rgb(1_9_22/0.14)] pt-3 text-sm text-[#3f4654]">{t("public.teacher.certNote")}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
