import { redirect } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { getLang, getT } from "@/lib/i18n";
import { normalizeCode } from "@/server/certificates/service";

export const metadata = { title: "Verify a certificate" };

async function check(form: FormData): Promise<void> {
  "use server";
  const raw = form.get("code");
  const code = typeof raw === "string" ? normalizeCode(raw).slice(0, 40) : "";
  if (code) redirect(`/verify/${encodeURIComponent(code)}`);
}

export default async function VerifyIndexPage() {
  const t = getT(await getLang());
  return (
    <main className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
          <Icon name="shield" className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{t("verify.title")}</h1>
        <p className="mt-2 text-slate-700">{t("verify.intro")}</p>
        <form action={check} className="mt-6 space-y-3">
          <label htmlFor="code" className="block text-sm font-semibold">
            {t("verify.label")}
          </label>
          <input
            id="code"
            name="code"
            required
            maxLength={40}
            autoComplete="off"
            placeholder="ACD-XXXXX-XXXXX"
            className="block min-h-11 w-full rounded-lg border border-slate-300 px-3 font-mono uppercase focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
          />
          <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl bg-indigo-600 font-semibold text-white hover:bg-indigo-700">
            {t("verify.check")}
          </button>
        </form>
      </div>
    </main>
  );
}
