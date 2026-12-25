"use client";

import Link from "next/link";
import { useState } from "react";
import { CourseGraph, GRAPH_NODES } from "@/components/art/CourseGraph";
import { Icon } from "@/components/ui/Icon";
import { formatNumber } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import type { LearningMap as MapData, MapLesson } from "@/server/portal/map";
import { ModulePath } from "./ModulePath";

/** Texts arrive translated from the server page; {n}, {a}, {b} and {lesson} are filled in here. */
export type MapLabels = Record<"title" | "count" | "module" | "minutes" | "done" | "now" | "open" | "locked" | "empty" | "wait" | "waitLink", string>;

const ICON = { done: "check", now: "play", open: "arrowRight", locked: "lock" } as const;
const MARK = { done: "bg-brand-600 text-white", now: "bg-white text-brand-600", open: "bg-white/20 text-white", locked: "bg-white/10 text-white/70" } as const;

/**
 * The course as a map, with the lessons of the picked module beside it. `lessonHref` is the path
 * in front of a lesson id; `waitHref` is where a locked lesson's advice leads.
 */
export function LearningMap({ map, lang, labels, lessonHref, waitHref }: { map: MapData; lang: Lang; labels: MapLabels; lessonHref: string; waitHref: string }) {
  const start = map.modules.findIndex((m) => m.state === "now");
  const [picked, setPicked] = useState(start >= 0 ? start : 0);
  const [asked, setAsked] = useState<string | null>(null);
  const n = (v: number) => formatNumber(v, lang);
  const mod = map.modules[picked] ?? map.modules[0];
  const pick = (i: number) => {
    setPicked(i);
    setAsked(null);
  };
  const nodes = map.modules.length === GRAPH_NODES.length ? map.modules.map((m, i) => ({ node: GRAPH_NODES[i], t: m.title, state: m.state })) : null;

  const row = (l: MapLesson) => (
    <>
      <span className={`grid h-7 w-7 shrink-0 place-items-center ${MARK[l.state]}`}>
        <Icon name={ICON[l.state]} className="h-3.5 w-3.5" label={labels[l.state]} />
      </span>
      <span className="min-w-0 flex-1 break-words">{l.title}</span>
      {l.minutes !== null ? <span className="shrink-0 text-[15px] text-white/65">{labels.minutes.replace("{n}", n(l.minutes))}</span> : null}
    </>
  );
  const rowClass = "flex min-h-14 w-full items-center gap-3 py-2.5 text-left text-[16px] leading-snug";

  return (
    <div className="@container">
      <section className="grid bg-ink text-white @min-[44rem]:grid-cols-[1.25fr_1fr]" aria-labelledby="map-title">
        <div className="map-ground p-5 tb:p-7">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 id="map-title" className="jost text-[23px] tb:text-[26px]">{labels.title}</h2>
            <p className="whitespace-nowrap text-[15px] text-white/80">{labels.count.replace("{a}", n(map.completed)).replace("{b}", n(map.total))}</p>
          </div>
          {nodes ? (
            <CourseGraph
              mods={nodes}
              done={nodes.filter((m) => m.state === "done").map((m) => m.node)}
              current={nodes.find((m) => m.state === "now")?.node ?? null}
              picked={GRAPH_NODES[picked]}
              onPick={(id) => pick(GRAPH_NODES.indexOf(id))}
            />
          ) : (
            <ModulePath modules={map.modules.map((m, i) => ({ ...m, number: n(i + 1) }))} picked={picked} onPick={pick} />
          )}
        </div>
        <div className="flex min-w-0 flex-col border-white/10 p-5 tb:p-7 @min-[44rem]:border-l">
          <div key={mod.id} className="rise">
            <p className="text-[15px] text-white/70">{labels.module.replace("{n}", n(picked + 1))}</p>
            <h3 className="jost mt-1 text-[30px] leading-[1.2]! tb:text-[34px]">{mod.title}</h3>
            {mod.subtitle ? <p className="mt-1 text-[16px] text-white/75">{mod.subtitle}</p> : null}
            {mod.lessons.length === 0 ? <p className="mt-6 border-t border-white/15 pt-4 text-[16px] text-white/75">{labels.empty}</p> : null}
            <ul className={mod.lessons.length > 0 ? "mt-6 border-b border-white/15" : ""}>
              {mod.lessons.map((l) => (
                <li key={l.id} className="border-t border-white/15">
                  {l.state === "locked" ? (
                    <button type="button" aria-expanded={asked === l.id} onClick={() => setAsked(asked === l.id ? null : l.id)} className={`${rowClass} cursor-pointer text-white/65 transition-colors hover:text-white`}>
                      {row(l)}
                    </button>
                  ) : (
                    <Link href={`${lessonHref}${encodeURIComponent(l.id)}`} aria-current={l.state === "now" ? "step" : undefined} className={`${rowClass} transition-colors hover:text-sky`}>
                      {row(l)}
                    </Link>
                  )}
                  {asked === l.id ? (
                    <p role="status" className="pb-4 pl-10 text-[16px] leading-relaxed text-white">
                      {labels.wait.replace("{lesson}", map.next?.title ?? "")}{" "}
                      <Link href={waitHref} className="inline-block font-medium text-sky underline underline-offset-4 hover:text-white">
                        {labels.waitLink}
                      </Link>
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
