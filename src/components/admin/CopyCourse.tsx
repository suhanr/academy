"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { duplicateCourseAction } from "@/server/builder/actions";

/** Makes a hidden copy of a course (without videos and students) and opens it. */
export function CopyCourse({ courseId, title, text, label, busyText, errors }: { courseId: string; title: string; text: string; label: string; busyText: string; errors: Record<string, string> }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        aria-label={label}
        disabled={busy}
        onClick={() =>
          start(async () => {
            setError("");
            const r = await duplicateCourseAction(courseId, title).catch(() => null);
            if (r?.ok) router.push(`/admin/courses/${encodeURIComponent(r.id)}`);
            else setError((r && errors[r.error]) || errors["error.generic"]!);
          })
        }
        className="min-h-11 cursor-pointer px-3 text-[15px] font-medium text-brand-600 hover:bg-brand-50 disabled:opacity-60 max-tb:-ml-3"
      >
        {busy ? busyText : text}
      </button>
      {error ? <p role="alert" className="text-[15px] text-rose-700">{error}</p> : null}
    </>
  );
}
