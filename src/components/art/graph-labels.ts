import type { GraphLabels } from "./ThinkingGraph";

/** The boxes of the graph in the order the modules of a course fill them (the same order as CourseGraph). */
const BOXES = ["base", "lang", "logic", "resp", "mid", "prompt", "verify", "tools"] as const;
/** The boxes are small: a longer name would be cut off. */
const FITS = 24;

/** Names the eight boxes after the course's eight modules. Any other course keeps the graph's own words. */
export function graphForCourse(labels: GraphLabels, modules: ReadonlyArray<{ title: string; subtitle: string }>): GraphLabels {
  if (modules.length !== BOXES.length || modules.some((m) => m.title.length > FITS)) return labels;
  const named = BOXES.flatMap((box, i) => [
    [box, modules[i].title],
    [`${box}Sub`, modules[i].subtitle],
  ]);
  return { ...labels, ...Object.fromEntries(named) };
}
