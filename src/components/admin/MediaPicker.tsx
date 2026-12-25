"use client";

import { useEffect, useState } from "react";
import type { MediaLabels } from "@/server/admin/media-labels";
import type { MediaItem } from "@/server/media/service";
import { MediaLibrary } from "./MediaLibrary";

/**
 * A form field that holds the site path of a library image (hidden input `name`). Shows the
 * current image, opens the library in a dialog to choose another one, and can clear it.
 */
export function MediaPicker({
  name,
  label,
  hint,
  labels,
  defaultValue,
  shape = "wide",
  kind = "image",
}: {
  name: string;
  label: string;
  hint?: string;
  labels: MediaLabels;
  defaultValue: string;
  shape?: "wide" | "round";
  /** Which files the library offers. A video picker also shows a video preview. */
  kind?: "image" | "video";
}) {
  const [value, setValue] = useState(defaultValue.startsWith("/media/") ? defaultValue : "");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open || items) return;
    let cancelled = false;
    fetch(`/api/admin/media?kind=${kind}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((data: { items: MediaItem[] }) => !cancelled && setItems(data.items))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [open, items, kind]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const preview = shape === "round" ? "h-20 w-20 rounded-full" : "aspect-video w-48 rounded-xl";
  return (
    <div className="space-y-2">
      <p className="text-[15px] font-medium">{label}</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className={`${preview} flex shrink-0 items-center justify-center overflow-hidden border border-slate-300 bg-slate-100 text-center text-[14px] text-slate-500`}>
          {value ? (
            kind === "video" ? (
              <video key={value} src={value} preload="metadata" muted playsInline aria-hidden="true" className="h-full w-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value} alt="" className="h-full w-full object-cover" />
            )
          ) : (
            <span className="px-2">{kind === "video" ? labels["admin.media.noneVideo"] : labels["admin.media.none"]}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] font-medium hover:bg-slate-50">
            {kind === "video" ? (value ? labels["admin.media.changeVideo"] : labels["admin.media.chooseVideo"]) : value ? labels["admin.media.change"] : labels["admin.media.choose"]}
          </button>
          {value ? (
            <button type="button" onClick={() => setValue("")} className="rounded-lg px-3 py-2 text-[15px] font-medium text-red-700 hover:bg-red-50">
              {labels["admin.media.remove"]}
            </button>
          ) : null}
        </div>
      </div>
      {hint ? <p className="text-[15px] text-slate-600">{hint}</p> : null}
      <input type="hidden" name={name} value={value} />

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-6" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={kind === "video" ? labels["admin.media.pickVideoTitle"] : labels["admin.media.pickTitle"]} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl bg-slate-50 p-5 sm:rounded-3xl sm:p-7">
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-2xl">{kind === "video" ? labels["admin.media.pickVideoTitle"] : labels["admin.media.pickTitle"]}</h2>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-1.5 text-[15px] font-medium hover:bg-slate-200">
                {labels["admin.media.close"]}
              </button>
            </div>
            {failed ? (
              <p role="alert" className="text-red-800">
                {labels["error.generic"]}
              </p>
            ) : items ? (
              <MediaLibrary
                labels={labels}
                kind={kind}
                initialItems={items}
                onPick={(item) => {
                  setValue(item.url);
                  setOpen(false);
                }}
              />
            ) : (
              <p className="py-10 text-center text-slate-600">{labels["admin.media.uploading"]}</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
