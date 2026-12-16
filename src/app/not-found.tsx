import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";

export default async function NotFound() {
  const t = getT(await getLang());
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
        <Icon name="search" className="h-8 w-8" />
      </span>
      <h1 className="mt-6 text-3xl font-extrabold tracking-tight">{t("notFound.title")}</h1>
      <p className="mt-3 text-slate-700">{t("notFound.body")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-700">
          {t("notFound.home")}
        </Link>
        <Link href="/courses" className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 font-semibold hover:bg-slate-50">
          {t("nav.courses")}
        </Link>
      </div>
    </main>
  );
}
