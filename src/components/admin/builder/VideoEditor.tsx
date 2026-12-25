"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatDuration } from "@/lib/format";
import { retryVideoAction } from "@/server/builder/actions";
import { EMPTY_INFO } from "@/server/builder/model";
import { FileDrop, QUIET } from "./bits";
import { useBuilder, useEnv } from "./context";
import { takeFiles } from "./editing";
import { VIDEO_ACCEPT } from "./uploads";

export function VideoEditor({ lessonId }: { lessonId: string }) {
  const env = useEnv();
  const { store, uploads, t, lang } = env;
  const slug = useBuilder((s) => s.course.slug);
  const video = useBuilder((s) => s.course.info[lessonId] ?? EMPTY_INFO).video;
  const upload = useBuilder((s) => s.uploads.find((u) => u.lessonId === lessonId && u.kind === "VIDEO"));
  const [busy, setBusy] = useState(false);

  const drop = (title: string, className = "") => <FileDrop accept={VIDEO_ACCEPT} title={title} hint={t("builder.video.hint")} onFiles={(f) => void takeFiles(env, lessonId, f)} className={className} />;

  if (upload) {
    const failed = upload.state === "failed";
    return (
      <div className="bg-white p-5" role={failed ? "alert" : undefined}>
        <p className="break-words text-[17px] font-medium">{upload.name}</p>
        <div role="progressbar" aria-label={t("builder.video.sending")} aria-valuenow={upload.percent} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-2.5 bg-slate-200">
          <div className={`h-full transition-[width] motion-reduce:transition-none ${failed ? "bg-rose-600" : "bg-brand-600"}`} style={{ width: `${upload.percent}%` }} />
        </div>
        <p className="mt-3 text-[16px]">{failed ? env.error(upload.error!) : upload.state === "waiting" ? t("builder.video.waiting") : t("builder.video.percent", { n: upload.percent })}</p>
        {failed ? null : <p className="mt-1 text-[15px] text-slate-600">{t("builder.video.keepOpen")}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {failed && upload.error !== "builder.upload.gone" ? <button type="button" onClick={() => uploads.retry(upload.id)} className="btn-gloss">{t("builder.retry")}</button> : null}
          <button type="button" onClick={() => uploads.cancel(upload.id)} className={QUIET}>{t("builder.video.stop")}</button>
        </div>
      </div>
    );
  }
  if (!video) return drop(t("builder.video.drop"), "min-h-56");
  if (video.status === "UPLOADING") return <div className="space-y-3"><p className="bg-white p-4 text-[16px]">{t("builder.video.halfway")}</p>{drop(t("builder.video.drop"), "min-h-48")}</div>;

  return (
    <div className="bg-white p-5">
      <div className="flex items-start gap-3">
        <Icon name={video.status === "READY" ? "check" : video.status === "FAILED" ? "close" : "clock"} className={`mt-1 h-5 w-5 ${video.status === "FAILED" ? "text-rose-600" : "text-brand-600"}`} />
        <div className="min-w-0">
          <p className="break-words text-[17px] font-medium">{video.name}</p>
          <p role="status" className="mt-1 text-[16px] text-slate-700">
            {video.status === "READY" ? t("builder.video.ready", { length: video.durationSec ? formatDuration(video.durationSec, lang) : "" }) : video.status === "FAILED" ? t("builder.video.failed") : t("builder.video.processing")}
          </p>
          {video.status === "PROCESSING" ? <p className="mt-1 text-[15px] text-slate-600">{t("builder.video.processingHint")}</p> : null}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {video.status === "READY" ? <a href={`/learn/${encodeURIComponent(slug)}/${lessonId}`} target="_blank" rel="noopener" className={QUIET}><Icon name="play" className="h-4 w-4" />{t("builder.video.watch")}</a> : null}
        {video.status === "FAILED" ? (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await retryVideoAction(lessonId).catch(() => null);
              setBusy(false);
              if (r?.ok) store.setInfo(lessonId, { video: { ...video, status: "PROCESSING", error: null } });
              else env.toast({ text: t("builder.video.again") });
            }}
            className="btn-gloss disabled:opacity-60"
          >
            {t("builder.retry")}
          </button>
        ) : null}
      </div>
      <div className="mt-4">{drop(t("builder.video.replace"))}</div>
    </div>
  );
}
