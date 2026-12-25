import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { loadClassroom } from "./load";

export const dynamic = "force-dynamic";

/** Course home: goes on with the first unfinished lesson; once there is none, this is the end of the course. */
export default async function LearnIndexPage({ params }: { params: Promise<{ slug: string }> }) {
  const { course, base } = await loadClassroom((await params).slug);
  const to = (id: string) => `${base}/${encodeURIComponent(id)}`;
  if (course.currentId) redirect(to(course.currentId));
  const lang = await getLang();
  const t = getT(lang);
  if (course.progress.total === 0) return <main className="bg-[#0a1832] p-6 text-[17px] text-white/80">{t("learn.noLessons")}</main>;

  return (
    <main>
      <section className="bg-brand-600 p-6 tb:p-12">
        <Icon name="award" className="h-10 w-10" />
        <h1 className="jost mt-6 text-[40px] font-medium! normal-case! leading-[1.15]! tb:text-[60px]">{t("classroom.end.title")}</h1>
        <p className="mt-3 break-words text-[20px] font-medium leading-snug tb:text-[24px]">{course.title}</p>
        <p className="mt-6 max-w-[36rem] text-[17px] text-white/90">{t("classroom.end.body").replace("{n}", formatNumber(course.progress.total, lang))}</p>
        <Link href={`/certificate/${encodeURIComponent(course.slug)}`} className="btn-light mt-8 h-[52px]">
          {t("classroom.end.certificate")}
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
      </section>
      <section aria-labelledby="all-lessons" className="mt-10">
        <h2 id="all-lessons" className="jost text-[28px] font-medium! normal-case! tb:text-[34px]">{t("classroom.end.lessons")}</h2>
        <p className="mt-2 text-[16px] text-white/70">{t("classroom.end.again")}</p>
        <div className="mt-6 grid gap-px bg-white/10 tb:grid-cols-2">
          {course.modules.map((m, i) => (
            <div key={m.id} className="bg-ink py-5 tb:p-5">
              <p className="flex gap-3 text-[18px] font-medium leading-snug">
                <span className="text-white/55">{formatNumber(i + 1, lang)}</span>
                <span className="min-w-0 break-words">{m.title}</span>
              </p>
              <ul className="mt-2">
                {m.lessons.map((l) => (
                  <li key={l.id}>
                    <Link href={to(l.id)} prefetch={false} className="flex min-h-11 items-center gap-3 py-1 text-[16px] leading-snug text-white/75 hover:text-white">
                      <Icon name="check" className="h-4 w-4 text-sky" />
                      <span className="min-w-0 break-words">{l.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
