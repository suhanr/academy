import { ContinueLink } from "@/components/learn/ContinueLink";
import { getLang, getT } from "@/lib/i18n";

/** The lesson was deleted or moved to another course, perhaps while the student had it open. */
export default async function LessonNotFound() {
  const t = getT(await getLang());
  return (
    <main className="bg-[#0a1832] p-6 tb:p-12">
      <h1 className="jost text-[34px] font-medium! normal-case! leading-[1.2]! tb:text-[44px]">{t("classroom.gone.title")}</h1>
      <p className="mt-4 max-w-[36rem] text-[17px] text-white/80">{t("classroom.gone.body")}</p>
      <ContinueLink label={t("classroom.gone.go")} />
    </main>
  );
}
