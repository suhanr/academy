import type { Metadata } from "next";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdminField } from "@/components/admin/AdminField";
import { AdminForm } from "@/components/admin/AdminForm";
import { FILE_ACCEPT } from "@/components/admin/builder/uploads";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { TopicFiles } from "@/components/classes/TopicFiles";
import { FORM, TOOLS } from "@/components/portal/list-style";
import { PageHead, Panel } from "@/components/portal/Shell";
import { Icon } from "@/components/ui/Icon";
import { fill } from "@/lib/fill";
import { formatNumber } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n";
import { adminErrors } from "@/server/admin/form-messages";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { createLiveCourseAction, outlineAction, outlineFormAction, placeSyllabusAction, saveLiveFactsAction, setLivePublishedAction } from "@/server/classes/actions";
import { getLiveCourse, hasOldOutline } from "@/server/classes/course";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getLang())("class.adm.course") };
}

export default async function SyllabusPage() {
  await requireAdminPage();
  const lang = await getLang();
  const t = getT(lang);
  const errors = adminErrors(t);
  const course = await getLiveCourse();
  const n = (v: number) => formatNumber(v, lang);
  const ask = { errors, pendingLabel: t("admin.working"), cancelLabel: t("admin.cancel"), confirmLabel: t("admin.confirm") };
  if (!course) {
    return (
      <main className="space-y-5">
        <PageHead title={t("class.adm.course")} />
        <Panel title={t("class.adm.noCourse")} className="max-w-3xl">
          <p className="mb-5 text-[17px] leading-relaxed text-slate-700">{t("class.adm.noCourseIntro")}</p>
          <ActionButton action={createLiveCourseAction} label={t("class.adm.createCourse")} variant="primary" {...ask} />
        </Panel>
      </main>
    );
  }
  const live = course.status === "PUBLISHED";
  const save = { submitLabel: t("admin.settings.save"), pendingLabel: t("admin.settings.saving"), successMessage: t("admin.settings.saved"), errors };
  const size = (bytes: number) => (bytes < 1024 * 1024 ? `${n(Math.max(1, Math.round(bytes / 1024)))} KB` : `${n(Math.round(bytes / 104_857.6) / 10)} MB`);
  const fileText = {
    add: t("class.adm.addFile"), adding: t("admin.media.uploading"), hint: t("class.adm.fileHint"), remove: t("admin.delete"), removing: t("admin.deleting"), sure: t("admin.confirmDelete"), yes: t("admin.confirm"), no: t("admin.cancel"),
    errors: { unsupported: t("builder.upload.type"), too_many: t("builder.upload.tooMany"), too_large: t("builder.upload.tooBig"), offline: t("builder.upload.offline") },
    action: errors,
  };
  const all = course.modules.flatMap((m) => m.topics);

  return (
    <main className="space-y-5">
      <PageHead title={t("class.adm.course")} intro={t(live ? "class.adm.isPublic" : "class.adm.isDraft")}>
        <ActionButton
          action={setLivePublishedAction.bind(null, course.id, !live)}
          label={t(live ? "class.adm.hide" : "class.adm.publish")}
          variant={live ? "default" : "primary"}
          confirmText={live ? t("class.adm.hideSure") : undefined}
          {...ask}
        />
      </PageHead>

      {hasOldOutline(course) ? (
        <Panel title={t("class.adm.newTitle")}>
          <p className="mb-5 max-w-2xl text-[17px] leading-relaxed text-slate-700">{t("class.adm.newIntro")}</p>
          <ActionButton action={placeSyllabusAction.bind(null, course.id)} label={t("class.adm.newPut")} variant="primary" confirmText={t("class.adm.newSure")} {...ask} confirmLabel={t("class.adm.newYes")} />
        </Panel>
      ) : null}

      <Panel title={t("class.adm.fee")}>
        <AdminForm action={saveLiveFactsAction.bind(null, course.id)} {...save} className={`${FORM} max-w-sm`}>
          <AdminField id="f-price" name="priceBdt" label={t("class.adm.fPrice")} hint={t("class.adm.priceHint")} kind="number" defaultValue={course.priceBdt} required maxLength={8} />
        </AdminForm>
      </Panel>

      <Panel title={t("class.adm.outline")} aside={<span className="text-[16px] text-slate-700">{fill(t("class.home.size"), { m: n(course.modules.length), c: n(course.classCount) })}</span>}>
        <p className="mb-5 max-w-2xl text-[16px] leading-relaxed text-slate-700">{t("class.adm.outlineIntro")}</p>
        <ol className="space-y-4">
          {course.modules.map((m, i) => (
            <li key={m.id} className="border border-slate-300">
              <details>
                <summary className="flex min-h-14 items-center gap-3 bg-paper px-4 py-2">
                  <span className="jost text-[20px] text-brand-600">{n(i + 1)}</span>
                  <span className="min-w-0 flex-1 text-[18px] font-medium leading-snug">{m.title}</span>
                  <span className="text-[15px] text-slate-600">{fill(t("class.adm.classesN"), { n: n(m.topics.length) })}</span>
                  <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                </summary>
                <div className="space-y-5 p-4">
                  <AdminForm action={outlineFormAction.bind(null, course.id, { do: "module", id: m.id })} {...save} className={`${FORM} grid items-end gap-4 space-y-0! tb:grid-cols-[3fr_2fr_auto]`}>
                    <AdminField id={`m-${m.id}`} name="title" label={t("class.adm.moduleName")} defaultValue={m.title} required maxLength={200} />
                    <AdminField id={`ms-${m.id}`} name="subtitle" label={t("class.adm.moduleSub")} defaultValue={m.subtitle} maxLength={200} />
                  </AdminForm>
                  <div className={TOOLS}>
                    {i > 0 ? <ActionButton action={outlineAction.bind(null, course.id, { do: "moveModule", id: m.id, by: -1 })} label={t("class.adm.up")} ariaLabel={`${t("class.adm.up")}: ${m.title}`} {...ask} /> : null}
                    {i < course.modules.length - 1 ? <ActionButton action={outlineAction.bind(null, course.id, { do: "moveModule", id: m.id, by: 1 })} label={t("class.adm.down")} ariaLabel={`${t("class.adm.down")}: ${m.title}`} {...ask} /> : null}
                    <ActionButton action={outlineAction.bind(null, course.id, { do: "dropModule", id: m.id })} label={t("class.adm.dropModule")} confirmText={t("class.adm.dropModuleSure")} ariaLabel={`${t("class.adm.dropModule")}: ${m.title}`} {...ask} />
                  </div>
                  <ol className="space-y-3">
                    {m.topics.map((x) => (
                      <li key={x.id} className="border-l-4 border-brand-600 bg-white pl-4">
                        <details>
                          <summary className="flex min-h-12 items-center gap-3 text-[17px]">
                            <span className="text-slate-600">{fill(t("class.number"), { n: n(x.number) })}</span>
                            <span className="min-w-0 flex-1 font-medium leading-snug">{x.title}</span>
                            {x.files.length > 0 ? <Icon name="file" className="h-4 w-4 text-brand-600" label={t("class.files")} /> : null}
                            <Icon name="chevronDown" className="chevron h-4 w-4 transition-transform" />
                          </summary>
                          <div className="space-y-5 pb-5 pt-2">
                            <AdminForm action={outlineFormAction.bind(null, course.id, { do: "topic", id: x.id })} {...save} className={FORM}>
                              <AdminField id={`t-${x.id}`} name="title" label={t("class.adm.topicName")} defaultValue={x.title} required maxLength={200} />
                              <AdminField id={`td-${x.id}`} name="description" label={t("class.adm.topicBody")} kind="textarea" rows={4} defaultValue={x.description} maxLength={5000} />
                            </AdminForm>
                            <div>
                              <h3 className="mb-2 text-[16px] font-medium">{t("class.files")}</h3>
                              <TopicFiles topicId={x.id} accept={FILE_ACCEPT} files={x.files.map((f) => ({ id: f.id, title: f.title, size: size(f.sizeBytes) }))} text={fileText} />
                            </div>
                            <div className={TOOLS}>
                              {x.number > 1 ? <ActionButton action={outlineAction.bind(null, course.id, { do: "moveTopic", id: x.id, by: -1 })} label={t("class.adm.up")} ariaLabel={`${t("class.adm.up")}: ${x.title}`} {...ask} /> : null}
                              {x.number < all.length ? <ActionButton action={outlineAction.bind(null, course.id, { do: "moveTopic", id: x.id, by: 1 })} label={t("class.adm.down")} ariaLabel={`${t("class.adm.down")}: ${x.title}`} {...ask} /> : null}
                              <ActionButton action={outlineAction.bind(null, course.id, { do: "dropTopic", id: x.id })} label={t("class.adm.dropTopic")} confirmText={t("class.adm.dropTopicSure")} ariaLabel={`${t("class.adm.dropTopic")}: ${x.title}`} {...ask} />
                            </div>
                          </div>
                        </details>
                      </li>
                    ))}
                  </ol>
                  <AdminForm action={outlineFormAction.bind(null, course.id, { do: "addTopic", id: m.id })} submitLabel={t("class.adm.addTopic")} pendingLabel={t("admin.working")} errors={errors} resetOnSuccess className={`${FORM} grid items-end gap-4 space-y-0! border-t border-slate-200 pt-4 tb:grid-cols-[1fr_auto]`}>
                    <AdminField id={`new-${m.id}`} name="title" label={t("class.adm.newTopic")} required maxLength={200} />
                  </AdminForm>
                </div>
              </details>
            </li>
          ))}
        </ol>
        <AdminForm action={outlineFormAction.bind(null, course.id, { do: "addModule" })} submitLabel={t("class.adm.addModule")} pendingLabel={t("admin.working")} errors={errors} resetOnSuccess className={`${FORM} mt-5 grid max-w-2xl items-end gap-4 space-y-0! tb:grid-cols-[1fr_auto]`}>
          <AdminField id="new-module" name="title" label={t("class.adm.newModule")} required maxLength={200} />
        </AdminForm>
      </Panel>

      <Panel title={t("class.adm.facts")}>
        <AdminForm action={saveLiveFactsAction.bind(null, course.id)} {...save} sticky className={FORM}>
          <AdminField id="f-title" name="title" label={t("class.adm.fTitle")} defaultValue={course.title} required maxLength={200} />
          <AdminField id="f-summary" name="summary" label={t("class.adm.fSummary")} kind="textarea" rows={3} defaultValue={course.summary} maxLength={500} />
          <AdminField id="f-desc" name="description" label={t("class.adm.fDescription")} kind="textarea" rows={5} defaultValue={course.description} maxLength={20000} />
          <div className="grid gap-4 tb:grid-cols-2">
            <AdminField id="f-out" name="outcomes" label={t("class.adm.fOutcomes")} hint={t("class.adm.oneLine")} kind="textarea" rows={6} defaultValue={course.outcomes} maxLength={3000} />
            <AdminField id="f-req" name="requirements" label={t("class.adm.fNeeds")} hint={t("class.adm.oneLine")} kind="textarea" rows={6} defaultValue={course.requirements} maxLength={2000} />
          </div>
          <div className="grid gap-4 tb:grid-cols-2">
            <AdminField id="f-in" name="instructorName" label={t("class.adm.fTeacher")} defaultValue={course.instructorName} maxLength={100} />
            <AdminField id="f-it" name="instructorTitle" label={t("class.adm.fTeacherTitle")} defaultValue={course.instructorTitle} maxLength={150} />
          </div>
          <AdminField id="f-ib" name="instructorBio" label={t("class.adm.fTeacherBio")} kind="textarea" rows={4} defaultValue={course.instructorBio} maxLength={1500} />
          <MediaPicker name="instructorImage" label={t("class.adm.fTeacherPhoto")} labels={mediaLabels(t)} defaultValue={course.instructorImage} />
        </AdminForm>
      </Panel>
    </main>
  );
}
