import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { getLang, getT } from "@/lib/i18n";
import { readChallengeToken } from "@/server/auth/cookies";
import { authFormErrors } from "@/server/auth/form-messages";
import { safeNextPath } from "@/server/auth/redirect";
import { isChallengeOpen } from "@/server/auth/two-step";
import { VerifyForm } from "./VerifyForm";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** The second step of an admin's login. Without an open login there is nothing to type here. */
export default async function VerifyLoginPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getT(await getLang());
  const next = safeNextPath((await searchParams).next);
  const again = { href: next ? `/login?next=${encodeURIComponent(next)}` : "/login", label: t("security.verify.again") };
  const open = await isChallengeOpen(await readChallengeToken());

  return (
    <AuthShell title={t("security.verify.title")}>
      {open ? (
        <VerifyForm
          next={next}
          again={again}
          errors={authFormErrors(t)}
          labels={{
            submit: t("security.verify.submit"),
            pending: t("auth.pleaseWait"),
            app: { intro: t("security.verify.intro"), code: t("security.verify.code"), other: t("security.verify.useRecovery") },
            recovery: { intro: t("security.verify.recoveryIntro"), code: t("security.verify.recoveryCode"), other: t("security.verify.useApp") },
          }}
        />
      ) : (
        <>
          <p className="text-[16px]">{t("security.error.expired")}</p>
          <Link href={again.href} className="btn-gloss w-full">
            {again.label}
          </Link>
        </>
      )}
    </AuthShell>
  );
}
