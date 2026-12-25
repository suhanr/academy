import { describe, expect, it } from "vitest";
import { lessonStates } from "@/lib/lesson-state";

const l = (id: string, completed = false, isFreePreview = false) => ({ id, completed, isFreePreview });
const list = (r: ReturnType<typeof lessonStates>) => [...r.states.values()].join(" ");

describe("lessonStates", () => {
  it("opens one lesson after another in a sequential course", () => {
    const r = lessonStates([l("a", true), l("b"), l("c"), l("d", false, true), l("e", true)], true);
    expect(list(r)).toBe("done open locked open done");
    expect(r.currentId).toBe("b");
  });
  it("opens everything otherwise", () => expect(list(lessonStates([l("a"), l("b")], false))).toBe("open open"));
  it("has no current lesson when all are done or there are none", () => {
    expect(lessonStates([l("a", true)], true).currentId).toBeNull();
    expect(lessonStates([], true).currentId).toBeNull();
  });
});
