"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { deleteLessonFileAction, renameLessonFileAction } from "@/server/builder/actions";
import type { FileRow } from "@/server/builder/content";
import { FIELD, FileDrop, QUIET, Trash } from "./bits";
import { useBuilder, useEnv } from "./context";
import { takeFiles } from "./editing";
import { FILE_ACCEPT } from "./uploads";

export function FileEditor({ lessonId, files }: { lessonId: string; files: FileRow[] }) {
  const env = useEnv();
  const { uploads, t } = env;
  const all = useBuilder((s) => s.uploads);
  const sending = all.filter((u) => u.lessonId === lessonId && u.kind === "FILE");
  return (
    <div className="space-y-3">
      {files.length + sending.length > 0 ? (
        <ul className="space-y-1.5">
          {files.map((f) => <FileLine key={f.id} lessonId={lessonId} file={f} />)}
          {sending.map((u) => (
            <li key={u.id} className="relative flex flex-wrap items-center gap-2 bg-white py-1 pl-4 pr-1">
              <span className="min-w-0 flex-1 break-words py-2 text-[16px]">{u.name}</span>
              <span role={u.state === "failed" ? "alert" : "status"} className={`text-[15px] ${u.state === "failed" ? "text-rose-700" : "text-slate-600"}`}>{u.state === "failed" ? env.error(u.error!) : t("builder.percent", { n: u.percent })}</span>
              {u.state === "failed" && u.error === "builder.upload.offline" ? <button type="button" onClick={() => uploads.retry(u.id)} className={QUIET}>{t("builder.retry")}</button> : null}
              <button type="button" aria-label={t("builder.file.cancel", { name: u.name })} onClick={() => uploads.cancel(u.id)} className="grid h-11 w-11 cursor-pointer place-items-center text-slate-500 hover:text-rose-600"><Icon name="close" className="h-4 w-4" /></button>
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-200"><span className="block h-full bg-brand-600" style={{ width: `${u.percent}%` }} /></span>
            </li>
          ))}
        </ul>
      ) : null}
      <FileDrop accept={FILE_ACCEPT} multiple title={t(files.length ? "builder.file.more" : "builder.file.drop")} hint={t("builder.file.hint")} onFiles={(f) => void takeFiles(env, lessonId, f)} className={files.length ? "" : "min-h-56"} />
    </div>
  );
}

function FileLine({ lessonId, file }: { lessonId: string; file: FileRow }) {
  const env = useEnv();
  const { store, t, num } = env;
  const [title, setTitle] = useState(file.title);
  const setFiles = (change: (files: FileRow[]) => FileRow[]) => store.setFiles(lessonId, change);

  const rename = async () => {
    const next = title.trim();
    if (next === file.title) return;
    if (!next) return setTitle(file.title);
    const r = await renameLessonFileAction(file.id, next).catch(() => null);
    if (r?.ok) return setFiles((l) => l.map((f) => (f.id === file.id ? { ...f, title: next } : f)));
    env.toast({ text: t("builder.failed") });
  };
  const remove = async () => {
    if (!(await env.ask({ title: t("builder.file.deleteTitle", { name: file.title }), body: t("builder.file.deleteBody"), yes: t("builder.deleteYes"), danger: true }))) return;
    const r = await deleteLessonFileAction(file.id).catch(() => null);
    if (r?.ok) setFiles((l) => l.filter((f) => f.id !== file.id));
    else env.toast({ text: r ? env.error(r.error) : t("builder.failed") });
  };
  const kb = file.sizeBytes / 1024;
  return (
    <li className="flex items-center gap-2 bg-white py-2 pl-3 pr-1">
      <span className="grid h-11 w-12 shrink-0 place-items-center bg-paper font-mono text-[12px] uppercase text-brand-700">{file.fileName.split(".").pop()}</span>
      <span className="min-w-0 flex-1">
        <input value={title} maxLength={150} aria-label={t("builder.file.name")} onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={`${FIELD} border-transparent! px-1! py-1! hover:border-slate-300!`} />
        <span className="block truncate px-1 text-[14px] text-slate-600">{file.fileName} · {kb < 1024 ? `${num(Math.max(1, Math.round(kb)))} KB` : `${num(Math.round(kb / 102.4) / 10)} MB`}</span>
      </span>
      <Trash label={t("builder.file.delete", { name: file.title })} onClick={() => void remove()} />
    </li>
  );
}
