"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type DragEvent, type FormEvent } from "react";
import { deleteMediaAction, updateMediaAction } from "@/server/admin/actions";
import type { MediaLabels } from "@/server/admin/media-labels";
import type { MediaItem } from "@/server/media/service";

// Client component: it must not import src/lib/i18n. The server page passes translated labels.

const inputClass = "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";

function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

async function send(url: string, method: "POST" | "PUT", file: File): Promise<MediaItem> {
  const body = new FormData();
  body.set("file", file);
  const res = await fetch(url, { method, body });
  const data = (await res.json().catch(() => null)) as { item?: MediaItem; error?: string } | null;
  if (!res.ok || !data?.item) throw new Error(data?.error ?? "generic");
  return data.item;
}

export function MediaLibrary({
  labels,
  initialItems,
  onPick,
}: {
  labels: MediaLabels;
  initialItems: MediaItem[];
  /** In picker mode: called when an image is clicked. Without it the library is in manage mode. */
  onPick?: (item: MediaItem) => void;
}) {
  const [items, setItems] = useState(initialItems);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => `${i.title} ${i.fileName} ${i.altText}`.toLowerCase().includes(q)) : items;
  }, [items, query]);
  const open = items.find((i) => i.id === openId) ?? null;

  function messageFor(e: unknown): string {
    const code = e instanceof Error ? e.message : "generic";
    if (code === "too_large") return labels["admin.media.errTooLarge"];
    if (code === "unsupported") return labels["admin.media.errUnsupported"];
    return labels["error.generic"];
  }

  async function uploadAll(files: FileList | File[]) {
    setError("");
    for (const file of Array.from(files)) {
      setBusy((n) => n + 1);
      try {
        const item = await send("/api/admin/media", "POST", file);
        setItems((prev) => [item, ...prev]);
      } catch (e) {
        setError(`${file.name}: ${messageFor(e)}`);
      } finally {
        setBusy((n) => n - 1);
      }
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 0) void uploadAll(event.dataTransfer.files);
  }

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors sm:flex-row sm:justify-between sm:text-left ${dragging ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-white/60"}`}
      >
        <p className="text-slate-700">{labels["admin.media.dropHint"]}</p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) void uploadAll(e.target.files);
            e.target.value = "";
          }}
        />
        <button type="button" onClick={() => fileInput.current?.click()} disabled={busy > 0} className="btn-gloss shrink-0 disabled:opacity-60">
          {busy > 0 ? labels["admin.media.uploading"] : labels["admin.media.upload"]}
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      {items.length > 0 ? (
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={labels["admin.media.search"]} aria-label={labels["admin.media.search"]} className={`${inputClass} max-w-sm`} />
      ) : null}

      {items.length === 0 && busy === 0 ? (
        <p className="py-10 text-center text-slate-600">{labels["admin.media.empty"]}</p>
      ) : shown.length === 0 ? (
        <p className="py-10 text-center text-slate-600">{labels["admin.media.noMatch"]}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => (onPick ? onPick(item) : setOpenId(item.id))}
                className="sheet group block w-full overflow-hidden text-left focus-visible:ring-2 focus-visible:ring-brand-600"
              >
                <span className="block aspect-[4/3] overflow-hidden bg-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.url} alt={item.altText} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </span>
                <span className="block p-3">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block text-xs text-slate-600">
                    {formatBytes(item.sizeBytes)}
                    {item.usedBy > 0 ? ` · ${labels["admin.media.usedBy"]}: ${item.usedBy}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && !onPick ? (
        <Details
          key={open.id}
          item={open}
          labels={labels}
          onClose={() => setOpenId(null)}
          onChanged={(next) => setItems((prev) => prev.map((i) => (i.id === next.id ? next : i)))}
          onDeleted={() => {
            setItems((prev) => prev.filter((i) => i.id !== open.id));
            setOpenId(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Details({
  item,
  labels,
  onClose,
  onChanged,
  onDeleted,
}: {
  item: MediaItem;
  labels: MediaLabels;
  onClose: () => void;
  onChanged: (item: MediaItem) => void;
  onDeleted: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [copied, setCopied] = useState(false);
  const replaceInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setMessage(null);
    startTransition(async () => {
      const result = await updateMediaAction(item.id, form).catch(() => ({ ok: false as const }));
      if (result.ok) {
        onChanged({ ...item, title: String(form.get("title") ?? "").trim(), altText: String(form.get("altText") ?? "").trim() });
        setMessage({ ok: true, text: labels["admin.media.saved"] });
      } else {
        setMessage({ ok: false, text: labels["error.generic"] });
      }
    });
  }

  async function onReplace(file: File) {
    setReplacing(true);
    setMessage(null);
    try {
      onChanged(await send(`/api/admin/media/${item.id}`, "PUT", file));
      setMessage({ ok: true, text: labels["admin.media.saved"] });
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setMessage({ ok: false, text: code === "too_large" ? labels["admin.media.errTooLarge"] : code === "unsupported" ? labels["admin.media.errUnsupported"] : labels["error.generic"] });
    } finally {
      setReplacing(false);
    }
  }

  function onDelete() {
    if (!window.confirm(labels["admin.media.deleteConfirm"])) return;
    startTransition(async () => {
      const result = await deleteMediaAction(item.id).catch(() => ({ ok: false as const }));
      if (result.ok) onDeleted();
      else setMessage({ ok: false, text: labels["error.generic"] });
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${item.url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={labels["admin.media.details"]} onClick={(e) => e.stopPropagation()} className="sheet max-h-[92vh] w-full max-w-3xl overflow-y-auto !rounded-b-none p-5 sm:!rounded-3xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-2xl">{labels["admin.media.details"]}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-slate-100">
            {labels["admin.media.close"]}
          </button>
        </div>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl bg-[conic-gradient(#e7ecea_25%,#f6f8f7_0_50%,#e7ecea_0_75%,#f6f8f7_0)] [background-size:20px_20px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={item.altText} className="max-h-72 w-full object-contain" />
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-slate-600">{labels["admin.media.size"]}</dt>
                <dd>{formatBytes(item.sizeBytes)}</dd>
              </div>
              {item.width && item.height ? (
                <div>
                  <dt className="text-slate-600">{labels["admin.media.dimensions"]}</dt>
                  <dd>
                    {item.width} × {item.height}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-slate-600">{labels["admin.media.usedBy"]}</dt>
                <dd>{item.usedBy}</dd>
              </div>
            </dl>
          </div>
          <div className="space-y-4">
            <form onSubmit={onSave} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="media-title" className="block text-sm font-medium">
                  {labels["admin.media.fieldTitle"]}
                </label>
                <input id="media-title" name="title" required maxLength={120} defaultValue={item.title} className={inputClass} />
              </div>
              <div className="space-y-1">
                <label htmlFor="media-alt" className="block text-sm font-medium">
                  {labels["admin.media.fieldAlt"]}
                </label>
                <input id="media-alt" name="altText" maxLength={300} defaultValue={item.altText} className={inputClass} />
              </div>
              <button type="submit" disabled={pending} className="btn-gloss !min-h-10 disabled:opacity-60">
                {pending ? labels["admin.media.saving"] : labels["admin.media.save"]}
              </button>
            </form>
            {message ? (
              <p role={message.ok ? "status" : "alert"} className={`rounded-lg border p-3 text-sm ${message.ok ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"}`}>
                {message.text}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              <input
                ref={replaceInput}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onReplace(file);
                  e.target.value = "";
                }}
              />
              <button type="button" onClick={() => replaceInput.current?.click()} disabled={replacing} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-60">
                {replacing ? labels["admin.media.replacing"] : labels["admin.media.replace"]}
              </button>
              <button type="button" onClick={copyLink} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
                {copied ? labels["admin.media.copied"] : labels["admin.media.copyLink"]}
              </button>
              <button type="button" onClick={onDelete} disabled={pending} className="ml-auto rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 disabled:opacity-60">
                {labels["admin.media.delete"]}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
