import type { CategoryKey, LevelKey } from "@/lib/catalog-meta";
import type { LessonBlockKind } from "@/lib/lesson-blocks";
import type { PracticeContent } from "@/lib/practice";
import type { WorksheetKey } from "./worksheets/files";

export type DemoPractice = PracticeContent & {
  title: string;
  /** Shown after a wrong try: a nudge, never the answer. */
  hint: string;
};

export type DemoLesson = {
  title: string;
  minutes: number;
  /** What is placed on the lesson, in reading order. VIDEO and LIVE stay empty for the trainer to fill. */
  blocks: LessonBlockKind[];
  description: string;
  /** Reading text in the markup of src/lib/lesson-text.ts. */
  body: string;
  /** Questions in the format of src/server/learning/quiz-text.ts. */
  quiz?: string;
  practice?: DemoPractice;
  file?: { title: string; fileName: string; worksheet: WorksheetKey };
};

export type DemoModule = { title: string; subtitle: string; lessons: DemoLesson[] };

export type DemoCourse = {
  slug: string;
  title: string;
  summary: string;
  description: string;
  priceBdt: number;
  category: CategoryKey;
  level: LevelKey;
  coverTheme: number;
  instructorTitle: string;
  outcomes: string[];
  requirements: string[];
  modules: DemoModule[];
};
