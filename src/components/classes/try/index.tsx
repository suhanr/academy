"use client";

import type { ReactNode } from "react";
import type { ModuleKey } from "@/content/live-course";
import { HandOver, Ladder, NextWord } from "./basics";
import { CutByWords, Storyboard } from "./media";
import { PictureWords } from "./picture";
import { AgentRun, GrowTool, MyProject } from "./system";
import { AskData, BreakDown, MeetingTo, SpotErrors, Voices } from "./work";

/** The thing to try of one module. `numbers`: where each module stands in the outline now. */
export function ModuleTry({ k, numbers }: { k: ModuleKey; numbers: Partial<Record<ModuleKey, number>> }) {
  const all: Record<ModuleKey, () => ReactNode> = {
    machine: () => <NextWord />, brief: () => <Ladder />, choose: () => <HandOver />,
    writing: () => <Voices />, research: () => <BreakDown />, verify: () => <SpotErrors />, data: () => <AskData />, office: () => <MeetingTo />,
    image: () => <PictureWords />, video: () => <Storyboard />, edit: () => <CutByWords />,
    tool: () => <GrowTool />, agent: () => <AgentRun />, project: () => <MyProject numbers={numbers} />,
  };
  return all[k]();
}
