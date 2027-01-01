"use client";

import { useRef, useState, type ReactNode } from "react";
import { Notice, Proposal } from "@/components/classes/jobs/messages";
import { Receipts, Reel, Studio } from "@/components/classes/jobs/pictures";
import { Quiz, Sources } from "@/components/classes/jobs/reading";
import { JOB_KEYS, type JobKey, type JobsCopy } from "@/components/classes/jobs/texts";
import { Clip } from "@/components/ui/Clip";
import { Icon } from "@/components/ui/Icon";
import { CLIPS } from "@/content/clips";
import type { Lang } from "@/lib/i18n";

export type JobsText = { pick: string; say: string; next: string; yours: string; note: string };

/** "Whatever you do": pick a profession, see it at work, and finish a small piece of its work by hand. */
export function Jobs({ jobs, lang, text }: { jobs: JobsCopy; lang: Lang; text: JobsText }) {
  const [at, setAt] = useState<JobKey>("student");
  const rail = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const job = jobs[at];

  const go = (key: JobKey) => {
    setAt(key);
    const box = rail.current, tile = box?.children[JOB_KEYS.indexOf(key)];
    if (!box || !(tile instanceof HTMLElement)) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ left: tile.offsetLeft - (box.clientWidth - tile.clientWidth) / 2, behavior: calm ? "auto" : "smooth" });
  };
  const next = () => {
    go(JOB_KEYS[(JOB_KEYS.indexOf(at) + 1) % JOB_KEYS.length]);
    stage.current?.focus({ preventScroll: true });
    // The button sits at the foot of the piece, so the next one starts above the screen on a phone.
    if (stage.current && stage.current.getBoundingClientRect().top < 0) stage.current.scrollIntoView({ block: "start" });
  };

  const pieces: Record<JobKey, ReactNode> = {
    student: <Quiz c={jobs.student} lang={lang} />,
    office: <Receipts c={jobs.office} lang={lang} />,
    editor: <Reel c={jobs.editor} lang={lang} />,
    journalist: <Notice c={jobs.journalist} lang={lang} />,
    freelancer: <Proposal c={jobs.freelancer} />,
    researcher: <Sources c={jobs.researcher} lang={lang} />,
    entrepreneur: <Studio c={jobs.entrepreneur} lang={lang} />,
  };

  return (
    <div className="mt-8">
      <div ref={rail} role="group" aria-label={text.pick} className="relative -mx-(--page-x) flex gap-2 overflow-x-auto px-(--page-x) pb-2 [scrollbar-width:none] dt:mx-0 dt:grid dt:grid-cols-7 dt:overflow-visible dt:px-0 dt:pb-0 [&::-webkit-scrollbar]:hidden">
        {JOB_KEYS.map((key) => {
          const on = key === at;
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => go(key)} className={`group w-[136px] shrink-0 cursor-pointer text-left transition-colors dt:w-auto ${on ? "bg-white text-brand-700" : "bg-white/12 text-white hover:bg-white/20"}`}>
              <span className="block aspect-[4/3] overflow-hidden bg-ink">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small bundled still */}
                <img src={CLIPS[key].poster} alt="" loading="lazy" className={`h-full w-full object-cover transition-opacity ${on ? "" : "opacity-75 group-hover:opacity-100"}`} />
              </span>
              <span className="flex min-h-12 items-center px-3 text-[17px] font-medium leading-tight">{jobs[key].name}</span>
            </button>
          );
        })}
      </div>

      <div ref={stage} tabIndex={-1} role="region" aria-label={job.name} className="mt-2 grid scroll-mt-20 text-slate-950 outline-none dt:grid-cols-[5fr_7fr]">
        {/* On a wide screen the whole scene shows, with the words below it; on a phone they lie over it. */}
        <div className="relative overflow-hidden bg-ink dt:flex dt:flex-col dt:bg-brand-600">
          <Clip file={CLIPS[at]} label={job.name} className="block aspect-[4/3] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink via-ink/80 to-transparent px-5 pb-5 pt-16 text-white dt:static dt:flex dt:flex-1 dt:flex-col dt:justify-center dt:bg-none dt:p-8">
            <p className="text-[16px] font-medium text-sky-200 dt:text-[18px] dt:text-white">{text.say}</p>
            <p className="mt-1 text-[19px] font-medium leading-snug dt:mt-3 dt:text-[32px]">{job.ask}</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-col bg-white p-4 tb:p-7 dt:min-h-[700px] dt:p-8">
          <h3 className="text-[26px] font-medium leading-tight tb:text-[32px]">{job.title}</h3>
          <p className="mb-5 mt-1.5 text-[17px] leading-snug text-slate-700">{job.lead}</p>
          <div key={at} className="job-rise">{pieces[at]}</div>
          <div className="mt-auto pt-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-slate-950/16 pt-4">
              <p className="max-w-md text-[17px] leading-snug"><b className="font-medium text-brand-700">{text.yours}</b> {job.yours}</p>
              <button type="button" onClick={next} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[17px] font-medium text-brand-700 hover:text-brand-600">{text.next}<Icon name="arrowRight" className="h-5 w-5" /></button>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-[16px] leading-snug text-white/80">{text.note}</p>
    </div>
  );
}
