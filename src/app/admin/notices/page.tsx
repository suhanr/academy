import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { FORM, TOOLS } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatDate, formatNumber } from "@/lib/format";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { createNoticeAction, deleteNoticeAction } from "@/server/admin/actions";
import { adminErrors } from "@/server/admin/form-messages";
import { requireAdminPage } from "@/server/admin/page-guard";
import { listCourseOptions } from "@/server/admin/queries";
import { getLiveCourse } from "@/server/classes/course";
import { listSlots } from "@/server/classes/slots";
import { mailEnabled } from "@/server/mail/mailer";
import { listNoticesForAdmin, NOTICE_KINDS } from "@/server/portal/notices";
import { getSite } from "@/server/site/mode";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("admin.notices.title") };
}

export default async function AdminNoticesPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const live = (await getSite()) === "live";
  const course = live ? await getLiveCourse() : null;
  const [notices, courses, slots] = await Promise.all([listNoticesForAdmin(live ? "LIVE" : "VIDEO"), live ? [] : listCourseOptions(), course ? listSlots(course.id) : []]);
  const mail = live && mailEnabled();
  const n = (v: number) => formatNumber(v, lang);
  const errors = adminErrors(t);
  return (
    <main className="space-y-5">
      <PageHead title={t(live ? "class.nav.notices" : "admin.notices.title")} intro={t(live ? (mail ? "class.adm.noticeMail" : "class.adm.noticeNoMail") : "admin.notices.intro")} />
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_3fr]">
        <Panel title={t("admin.notices.new")}>
          <AdminForm action={createNoticeAction} submitLabel={t("admin.notices.post")} pendingLabel={t("admin.notices.posting")} successMessage={t("admin.notices.posted")} errors={errors} resetOnSuccess className={FORM}>
            <AdminField id="n-title" name="title" label={t("admin.notices.fTitle")} required maxLength={200} />
            <AdminField id="n-body" name="body" label={t("admin.notices.fBody")} kind="textarea" rows={5} maxLength={3000} />
            <AdminField id="n-kind" name="kind" label={t("admin.notices.fKind")} kind="select" defaultValue="GENERAL" options={NOTICE_KINDS.map((k) => ({ value: k, label: t(`portal.kind.${k}` as MessageKey) }))} />
            {course ? <input type="hidden" name="courseId" value={course.id} /> : null}
            {live ? (
              <AdminField id="n-slot" name="batchId" label={t("class.adm.forWhom")} kind="select" defaultValue="" options={[{ value: "", label: t("class.adm.allStudents") }, ...slots.map((s) => ({ value: s.id, label: s.name }))]} />
            ) : (
            <AdminField
              id="n-course"
              name="courseId"
              label={t("admin.notices.fCourse")}
              kind="select"
              defaultValue=""
              options={[{ value: "", label: t("admin.notices.allCourses") }, ...courses.map((c) => ({ value: c.id, label: c.title }))]}
            />
            )}
          </AdminForm>
        </Panel>
        <Panel title={t("admin.notices.list")}>
          {notices.length === 0 ? <p className="text-[16px] text-slate-700">{t("admin.notices.empty")}</p> : null}
          <ul className="divide-y divide-slate-200">
            {notices.map((notice) => (
              <li key={notice.id} className="flex flex-wrap items-start justify-between gap-3 py-5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-[15px] text-slate-600">
                    {t(`portal.kind.${notice.kind}` as MessageKey)}, {formatDate(notice.publishedAt, lang)} ({live ? (notice.slotName ?? t("class.adm.allStudents")) : (notice.courseTitle ?? t("admin.notices.allCourses"))})
                  </p>
                  <p className="mt-0.5 break-words text-[18px] font-medium leading-snug">{notice.title}</p>
                  {notice.mails.total > 0 ? <p className="text-[15px] text-slate-600">{fill(t("class.adm.mailsSent"), { a: n(notice.mails.sent), b: n(notice.mails.total) })}</p> : null}
                  {notice.body ? <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-[16px] leading-relaxed text-slate-700">{notice.body}</p> : null}
                </div>
                <div className={TOOLS}>
                  <ActionButton
                    action={deleteNoticeAction.bind(null, notice.id)}
                    label={t("admin.delete")}
                    pendingLabel={t("admin.deleting")}
                    errors={errors}
                    confirmText={t("admin.confirmDelete")}
                    confirmLabel={t("admin.confirm")}
                    cancelLabel={t("admin.cancel")}
                    ariaLabel={`${t("admin.delete")}: ${notice.title}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      {courses.length > 0 ? (
        <Panel title={t("admin.notices.live")}>
          <ul className="grid gap-x-8 tb:grid-cols-2">
            {courses.map((c) => (
              <li key={c.id} className="border-t border-slate-200">
                <Link href={`/admin/courses/${encodeURIComponent(c.id)}/live`} className="flex min-h-12 items-center justify-between gap-3 py-2 text-[16px] leading-snug transition-colors hover:text-brand-700">
                  {c.title}
                  <Icon name="arrowRight" className="h-4 w-4" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </main>
  );
}
