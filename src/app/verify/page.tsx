import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHead } from "@/components/home/Section";
import { getLang, getT } from "@/lib/i18n";
import { pageMeta } from "@/lib/page-meta";
import { normalizeCode } from "@/server/certificates/service";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const t = getT(lang);
  return pageMeta({ title: t("verify.title"), description: t("public.meta.verifyBody"), path: "/verify", lang });
}

async function check(form: FormData): Promise<void> {
  "use server";
  const raw = form.get("code");
  const code = typeof raw === "string" ? normalizeCode(raw).slice(0, 40) : "";
  if (code) redirect(`/verify/${encodeURIComponent(code)}`);
}

export default async function VerifyIndexPage() {
  const t = getT(await getLang());
  return (
    <main className="bg-ink text-white">
      <PageHead crumb={t("public.teacher.cert")} title={t("verify.title")} lead={t("verify.intro")}>
        <form action={check} className="mt-10 max-w-2xl">
          <label htmlFor="code" className="block text-[16px] font-medium text-white/90">
            {t("verify.label")}
          </label>
          <div className="mt-2 flex flex-col bg-white min-[480px]:flex-row">
            <input
              id="code"
              name="code"
              required
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="ACD-XXXXX-XXXXX"
              className="h-14 min-w-0 bg-transparent px-4 font-mono text-[18px] uppercase min-[480px]:flex-1 text-slate-950 outline-none placeholder:text-[#5b6472] focus-visible:shadow-[inset_0_-3px_0_var(--color-brand-600)]"
            />
            <button type="submit" className="btn-gloss h-14 shrink-0">
              {t("verify.check")}
            </button>
          </div>
        </form>
      </PageHead>
    </main>
  );
}
