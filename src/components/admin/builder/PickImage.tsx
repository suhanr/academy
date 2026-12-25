"use client";

import { useEffect, useState } from "react";
import { MediaLibrary } from "@/components/admin/MediaLibrary";
import { Icon } from "@/components/ui/Icon";
import type { MediaItem } from "@/server/media/service";
import { Sheet } from "./bits";
import { useEnv } from "./context";

/** The media library, opened to choose (or add) one picture. */
export function PickImage({ onPick, onClose }: { onPick: (item: MediaItem) => void; onClose: () => void }) {
  const { t, media } = useEnv();
  const [items, setItems] = useState<MediaItem[] | "failed" | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch("/api/admin/media?kind=image", { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((data: { items: MediaItem[] }) => setItems(data.items))
      .catch(() => !stop.signal.aborted && setItems("failed"));
    return () => stop.abort();
  }, []);
  return (
    <Sheet label={t("builder.picture.title")} onClose={onClose} className="max-w-[56rem]">
      <div className="p-4 tb:p-7">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="jost text-[26px] normal-case">{t("builder.picture.title")}</h2>
          <button type="button" aria-label={t("builder.close")} onClick={onClose} className="grid h-12 w-12 cursor-pointer place-items-center text-slate-600 hover:text-brand-600">
            <Icon name="close" className="h-6 w-6" />
          </button>
        </div>
        {items === "failed" ? <p role="alert" className="text-[16px] text-rose-700">{t("builder.failed")}</p> : items ? <MediaLibrary labels={media} kind="image" initialItems={items} onPick={onPick} /> : <p role="status" className="py-12 text-center text-[16px]">{t("builder.loading")}</p>}
      </div>
    </Sheet>
  );
}
