"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/admin/ActionButton";
import { deleteLessonFileAction } from "@/server/builder/actions";

type Text = { add: string; adding: string; hint: string; remove: string; removing: string; sure: string; yes: string; no: string; errors: Record<"unsupported" | "too_many" | "too_large" | "offline", string>; action: Record<string, string> };

/** The files of one class topic: a row each, and a button that sends a new one. */
export function TopicFiles({ topicId, files, accept, text }: { topicId: string; files: { id: string; title: string; size: string }[]; accept: string; text: Text }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(file: File) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/lesson-files?${new URLSearchParams({ lessonId: topicId, name: file.name })}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
      if (res.ok) router.refresh();
      else {
        const code = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
        setError(res.status === 413 ? text.errors.too_large : code === "unsupported" || code === "too_many" ? text.errors[code] : text.errors.offline);
      }
    } catch {
      setError(text.errors.offline);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      {files.length > 0 ? (
        <ul className="space-y-2">
          {files.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 bg-paper px-3 py-2">
              <a href={`/api/lesson-files/${encodeURIComponent(f.id)}`} download className="min-w-0 flex-1 break-words text-[16px] underline-offset-4 hover:underline">
                {f.title} <span className="text-slate-600">({f.size})</span>
              </a>
              <ActionButton
                action={async () => {
                  const r = await deleteLessonFileAction(f.id);
                  if (r.ok) router.refresh();
                  return r;
                }}
                label={text.remove}
                pendingLabel={text.removing}
                errors={text.action}
                confirmText={text.sure}
                confirmLabel={text.yes}
                cancelLabel={text.no}
                ariaLabel={`${text.remove}: ${f.title}`}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <input ref={input} type="file" accept={accept} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files?.[0] && void send(e.target.files[0])} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="min-h-11 cursor-pointer border border-slate-300 bg-white px-4 text-[16px] font-medium transition-colors hover:border-brand-600 hover:text-brand-700 disabled:opacity-60">
        {busy ? text.adding : text.add}
      </button>
      <p className="text-[14px] text-slate-600">{text.hint}</p>
      {error ? <p role="alert" className="border border-red-300 bg-red-50 px-3 py-2 text-[15px] text-red-800">{error}</p> : null}
    </div>
  );
}
