"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { Lang } from "@/lib/i18n";

export type JoinText = { enter: string; opens: string; live: string; day: string; hour: string; minute: string; second: string; left: string; newTab: string };

/**
 * The way into a class: counts down to the start, and becomes the button when the door opens. The
 * server's clock counts (`now`), not the phone's, and the server checks the time again at the door.
 */
export function JoinClass({ id, now, startsAt, opensAt, closesAt, lang, text }: { id: string; now: number; startsAt: number; opensAt: number; closesAt: number; lang: Lang; text: JoinText }) {
  const router = useRouter();
  const [time, setTime] = useState(now);
  useEffect(() => {
    const ahead = now - Date.now();
    const timer = setInterval(() => setTime(Date.now() + ahead), 1000);
    return () => clearInterval(timer);
  }, [now]);
  const over = time > closesAt;
  // Once the class is over the page shows the next one.
  useEffect(() => {
    if (over) router.refresh();
  }, [over, router]);

  const open = time >= opensAt && !over;
  const left = Math.max(0, Math.ceil((startsAt - time) / 1000));
  const digits = new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US", { minimumIntegerDigits: 2, useGrouping: false });
  const days = Math.floor(left / 86_400);
  const parts: [number, string][] = [
    ...(days > 0 ? ([[days, text.day]] as [number, string][]) : []),
    [Math.floor(left / 3600) % 24, text.hour],
    [Math.floor(left / 60) % 60, text.minute],
    ...(days > 0 ? [] : ([[left % 60, text.second]] as [number, string][])),
  ];
  return (
    <div className="flex flex-col gap-4">
      {left > 0 ? (
        <div role="timer" aria-label={text.left}>
          <p className="label text-white/70">{text.left}</p>
          <p className="mt-2 flex gap-2" suppressHydrationWarning>
            {parts.map(([value, unit]) => (
              <span key={unit} className="min-w-[4.6rem] bg-white/10 px-3 py-2 text-center">
                <span className="jost block text-[32px] leading-none! tabular-nums">{digits.format(value)}</span>
                <span className="text-[14px] text-white/75">{unit}</span>
              </span>
            ))}
          </p>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-[18px] font-medium">
          <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
          {text.live}
        </p>
      )}
      {open ? (
        <a href={`/api/classes/${encodeURIComponent(id)}/join`} target="_blank" rel="noreferrer" className="flex min-h-[60px] items-center justify-between gap-4 bg-white px-5 text-[19px] font-medium text-brand-600 transition-colors hover:bg-slate-100">
          {text.enter}
          <span className="sr-only">({text.newTab})</span>
          <Icon name="video" className="h-5 w-5" />
        </a>
      ) : (
        <p className="border border-white/20 px-5 py-4 text-[16px] leading-relaxed text-white/85">{text.opens}</p>
      )}
    </div>
  );
}
