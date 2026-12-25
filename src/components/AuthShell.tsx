import type { ReactNode } from "react";
import { HeroVortex } from "@/components/art/HeroVortex";

/**
 * The frame of every account screen: the home page's moving background, one big line on the left and
 * a white card on the right. A "\n" in the title starts a new line. Works in server and client components.
 */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="relative overflow-hidden bg-[linear-gradient(#0a4a9e_0%,#07306a_55%,#010916_100%)] text-white">
      <div aria-hidden="true" className="absolute inset-0">
        <HeroVortex />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(transparent,#010916)]" />
      <div className="relative grid min-h-[calc(100svh-4.25rem)] content-center items-center gap-8 px-page py-10 dt:grid-cols-[1fr_27rem] dt:content-stretch dt:gap-16">
        <h1 key={title} className="jost lift-in whitespace-pre-line text-[42px] max-[360px]:text-[35px] font-medium! leading-[1.16]! tb:text-[64px] dt:self-end dt:pb-6 dt:text-[min(84px,5.6vw)]">
          {title}
        </h1>
        <div className="w-full space-y-4 bg-white p-6 text-slate-950 shadow-[0_40px_80px_-20px_rgb(0_0_0/0.6)] tb:max-w-[34rem] tb:p-9 dt:max-w-none">{children}</div>
      </div>
    </main>
  );
}
