import Link from "next/link";
import { AdminForm } from "@/components/admin/AdminForm";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { formatBdt, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { getLang, getT, type Lang, type MessageKey } from "@/lib/i18n";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getTwoStep, RECOVERY_CODES } from "@/server/auth/two-step";
import { BACKUPS_KEPT, getBackupKey, listBackups } from "@/server/backup/service";
import { markEventsSeenAction, setBackupPasswordAction, startBackupAction } from "@/server/security/actions";
import { listSecurityEvents, type SecurityEventRow } from "@/server/security/alerts";
import { listChanges } from "@/server/security/audit-view";
import { backupFailure, changeText, eventText, fieldsText, securityErrors } from "@/server/security/messages";
import { qrPath } from "@/server/security/qr";
import { Field } from "./Field";
import { More, TwoStep, type TwoStepView } from "./TwoStep";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
type Texts = { t: (key: MessageKey) => string; lang: Lang };

export default async function AdminSecurityPage({ searchParams }: { searchParams: SearchParams }) {
  const admin = await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const texts = { t, lang };
  const page = Number((await searchParams).page);
  return (
    <main className="space-y-5">
      <h1 className="jost text-[34px] tb:text-[44px]">{t("security.title")}</h1>
      <TwoStepPart {...texts} adminId={admin.id} email={admin.email} />
      <AlertsPart {...texts} />
      <BackupsPart {...texts} email={admin.email} />
      <ChangesPart {...texts} page={page} />
    </main>
  );
}

async function TwoStepPart({ t, lang, adminId, email }: Texts & { adminId: string; email: string }) {
  const now = await getTwoStep(adminId);
  const n = (value: number) => formatNumber(value, lang);
  const view: TwoStepView =
    now.state === "pairing"
      ? { ...now, qr: qrPath(now.uri) }
      : now.state === "on"
        ? {
            state: "on",
            since: t("security.twoStep.since").replace("{date}", formatDate(now.since, lang)),
            codesLeft: t("security.twoStep.codesLeft").replace("{n}", n(now.codesLeft)),
            low: now.codesLeft <= RECOVERY_CODES / 4,
          }
        : now;
  return (
    <Panel title={t("security.twoStep.title")}>
      <TwoStep
        view={view}
        email={email}
        numbers={[1, 2, 3].map(n)}
        errors={securityErrors(t)}
        labels={{
          offTitle: t("security.twoStep.offTitle"),
          offText: t("security.twoStep.offText"),
          start: t("security.twoStep.start"),
          step1: t("security.twoStep.step1"),
          step2: t("security.twoStep.step2"),
          qr: t("security.twoStep.qr"),
          manual: t("security.twoStep.manual"),
          openApp: t("security.twoStep.openApp"),
          step3: t("security.twoStep.step3"),
          confirm: t("security.twoStep.confirm"),
          cancel: t("security.twoStep.cancel"),
          on: t("security.twoStep.on"),
          codesLow: t("security.twoStep.codesLow"),
          codesTitle: t("security.twoStep.codesTitle"),
          codesText: t("security.twoStep.codesText"),
          copy: t("security.twoStep.copy"),
          copied: t("security.twoStep.copied"),
          saved: t("security.twoStep.saved"),
          newCodes: t("security.twoStep.newCodes"),
          newCodesText: t("security.twoStep.newCodesText"),
          turnOff: t("security.twoStep.turnOff"),
          turnOffText: t("security.twoStep.turnOffText"),
          password: t("security.twoStep.password"),
          code: t("security.twoStep.code"),
          appCode: t("security.verify.code"),
          working: t("admin.working"),
        }}
      />
    </Panel>
  );
}

async function AlertsPart({ t, lang }: Texts) {
  const { unseen, recent } = await listSecurityEvents();
  const item = (e: SecurityEventRow) => (
    <li key={e.id} className="border-t border-slate-200 py-3 text-[16px]">
      <p className="break-words">{eventText(e, t, lang)}</p>
      <p className="mt-1 text-[14px] text-slate-600 [overflow-wrap:anywhere]">
        {formatDateTime(e.at, lang)}
        {e.ip ? ` · ${t("security.alerts.ip").replace("{ip}", e.ip)}` : null}
      </p>
    </li>
  );
  const passwordAtRisk = unseen.some((e) => e.kind === "TWO_STEP_FAILED" || e.kind === "RECOVERY_CODE_USED");
  return (
    <Panel title={t("security.alerts.title")}>
      {unseen.length === 0 ? (
        <p className="flex items-center gap-2 text-[16px]">
          <Icon name="check" className="h-5 w-5 text-emerald-700" />
          {t("security.alerts.none")}
        </p>
      ) : (
        <div className="border-l-4 border-amber-500 bg-amber-50 px-4 pb-4 tb:px-5">
          <ul className="[&>li:first-child]:border-t-0 [&>li]:border-amber-200">{unseen.map(item)}</ul>
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
            <AdminForm action={markEventsSeenAction.bind(null, unseen[0].at.toISOString())} submitLabel={t("security.alerts.seen")} pendingLabel={t("admin.working")} errors={securityErrors(t)}>
              {null}
            </AdminForm>
            {passwordAtRisk ? (
              <Link href="/dashboard/profile" className="inline-flex min-h-11 items-center text-[16px] font-medium text-brand-700 underline underline-offset-4">
                {t("security.alerts.changePassword")}
              </Link>
            ) : null}
          </div>
        </div>
      )}
      {recent.length > 0 ? (
        <div className="mt-4 border-b border-slate-200">
          <More title={`${t("security.alerts.recent")} (${formatNumber(recent.length, lang)})`}>
            <ul>{recent.map(item)}</ul>
          </More>
        </div>
      ) : null}
    </Panel>
  );
}

function backupSize(bytes: number, lang: Lang): string {
  return bytes < 1e6 ? `${formatNumber(Math.max(1, Math.round(bytes / 1e3)), lang)} KB` : `${formatNumber(Math.round(bytes / 1e6), lang)} MB`;
}

async function BackupsPart({ t, lang, email }: Texts & { email: string }) {
  const [stored, backups] = await Promise.all([getBackupKey(), listBackups()]);
  const errors = securityErrors(t);
  const running = backups.some((b) => b.state === "running");
  const passwordForm = (
    <AdminForm action={setBackupPasswordAction} submitLabel={t("security.backup.save")} pendingLabel={t("admin.working")} successMessage={t("security.backup.savedNote")} resetOnSuccess errors={errors} className="max-w-md space-y-4">
      {/* The login password comes first, next to its user name, so that a password manager keeps the two passwords apart. */}
      <input type="text" autoComplete="username" defaultValue={email} hidden readOnly />
      <Field id="backup-own" name="password" type="password" label={t("security.twoStep.password")} autoComplete="current-password" maxLength={1024} />
      {/* Readable on purpose: it has to go on paper exactly as typed. */}
      <Field id="backup-new" name="backupPassword" type="text" label={t("security.backup.password")} hint={t("security.backup.passwordHint")} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={1024} />
      <p className="border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-[16px]">{t("security.backup.warning")}</p>
    </AdminForm>
  );
  return (
    <Panel title={t("security.backup.title")}>
      {stored ? (
        <>
          <p className="max-w-[65ch] text-[16px]">{t("security.backup.nightly").replace("{n}", formatNumber(BACKUPS_KEPT, lang))}</p>
          <p className="mb-4 mt-2 max-w-[65ch] text-[15px] text-slate-600">{t("security.backup.content")}</p>
          {running ? (
            <AutoRefresh everyMs={4000} />
          ) : (
            <AdminForm action={startBackupAction} submitLabel={t("security.backup.now")} pendingLabel={t("admin.working")} errors={errors}>
              {null}
            </AdminForm>
          )}
        </>
      ) : (
        <>
          <p className="jost text-[24px] tb:text-[28px]">{t("security.backup.offTitle")}</p>
          <p className="mt-2 max-w-[65ch] text-[16px]">{t("security.backup.offText")}</p>
          <p className="mb-5 mt-2 max-w-[65ch] text-[15px] text-slate-600">{t("security.backup.content")}</p>
          {passwordForm}
        </>
      )}
      {stored || backups.length > 0 ? (
        <div aria-live="polite" className="mt-5">
          {backups.length === 0 ? <p className="text-[16px] text-slate-600">{t("security.backup.none")}</p> : null}
          <ul>
            {backups.map((b) => (
              <li key={b.id} className="flex min-h-14 flex-wrap items-center justify-between gap-x-5 gap-y-1 border-t border-slate-200 py-2 text-[16px]">
                <span>
                  {formatDateTime(b.startedAt, lang)}
                  {b.state === "ready" ? <span className="ml-3 text-[15px] text-slate-600">{backupSize(b.sizeBytes, lang)}</span> : null}
                </span>
                {b.state === "ready" ? (
                  // A plain link: next/link would fetch the file ahead of the click.
                  <a href={`/admin/security/backup/${encodeURIComponent(b.id)}`} aria-label={t("security.backup.downloadOf").replace("{date}", formatDateTime(b.startedAt, lang))} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-4">
                    {t("security.backup.download")}
                  </a>
                ) : b.state === "running" ? (
                  <span className="text-brand-700">{t("security.backup.running")}</span>
                ) : b.state === "gone" ? (
                  <span className="text-slate-600">{t("security.backup.gone")}</span>
                ) : (
                  <span className="min-w-0 break-words text-red-800">
                    {t("security.backup.failed")}: {backupFailure(b.error, t)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {stored ? (
        <div className="border-b border-slate-200">
          <More title={t("security.backup.change")}>
            <p className="mb-4 max-w-[65ch] text-[16px] text-slate-700">{t("security.backup.changeText").replace("{date}", formatDate(stored.setAt, lang))}</p>
            {passwordForm}
          </More>
        </div>
      ) : null}
    </Panel>
  );
}

async function ChangesPart({ t, lang, page: wanted }: Texts & { page: number }) {
  const { changes, page, pages } = await listChanges(wanted);
  const n = (value: number) => formatNumber(value, lang);
  const turn = (to: number, label: string, side: string) =>
    to < 1 || to > pages ? (
      <span aria-hidden="true" />
    ) : (
      <Link href={`/admin/security?page=${to}#changes`} className={`btn-ink whitespace-nowrap ${side}`}>
        {label}
      </Link>
    );
  return (
    <div id="changes" className="scroll-mt-24">
      <Panel title={t("security.audit.title")}>
        <p className="mb-3 text-[16px] text-slate-600">{changes.length > 0 ? t("security.audit.intro") : t("security.audit.empty")}</p>
        <ul>
          {changes.map((c) => {
            const fields = fieldsText(c.fields, t);
            return (
              <li key={c.id} className="border-t border-slate-200 py-3 text-[16px]">
                <p className="break-words">
                  <strong className="font-semibold">{c.who ?? t("security.audit.server")}</strong> {changeText(c, t)}
                </p>
                <p className="mt-1 break-words text-[14px] text-slate-600">
                  {[formatDateTime(c.at, lang), c.course, c.amountBdt === null ? null : formatBdt(c.amountBdt, lang), fields ? t("security.audit.fields").replace("{fields}", () => fields) : null].filter(Boolean).join(" · ")}
                </p>
              </li>
            );
          })}
        </ul>
        {pages > 1 ? (
          <nav aria-label={t("security.audit.title")} className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-slate-200 pt-4">
            {turn(page - 1, t("security.audit.newer"), "justify-self-start")}
            <span className="text-center text-[15px]">{t("security.audit.page").replace("{page}", n(page)).replace("{pages}", n(pages))}</span>
            {turn(page + 1, t("security.audit.older"), "justify-self-end")}
          </nav>
        ) : null}
      </Panel>
    </div>
  );
}
