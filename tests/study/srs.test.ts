import { describe, expect, it } from "vitest";
import { GRADES, isGrade, nextState, NEW_CARD } from "@/server/study/srs";

const now = new Date("2026-12-17T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

describe("spaced repetition", () => {
  it("brings a missed card back within minutes and lowers its ease", () => {
    const next = nextState({ ease: 2.5, intervalDays: 10, reps: 4 }, GRADES.again, now);
    expect(next).toMatchObject({ intervalDays: 0, reps: 0, ease: 2.3 });
    expect(next.dueAt.getTime() - now.getTime()).toBe(10 * 60 * 1000);
  });

  it("never lets the ease fall below 1.3", () => {
    let state: { ease: number; intervalDays: number; reps: number } = { ...NEW_CARD };
    for (let i = 0; i < 20; i++) state = nextState(state, GRADES.again, now);
    expect(state.ease).toBe(1.3);
  });

  it("schedules a new card for tomorrow when good, in three days when easy", () => {
    expect(nextState(NEW_CARD, GRADES.good, now).dueAt.getTime() - now.getTime()).toBe(DAY);
    expect(nextState(NEW_CARD, GRADES.easy, now).dueAt.getTime() - now.getTime()).toBe(3 * DAY);
    expect(nextState(NEW_CARD, GRADES.hard, now).intervalDays).toBe(1);
  });

  it("grows the interval with each success, easy more than good more than hard", () => {
    const prev = { ease: 2.5, intervalDays: 10, reps: 3 };
    const hard = nextState(prev, GRADES.hard, now).intervalDays;
    const good = nextState(prev, GRADES.good, now).intervalDays;
    const easy = nextState(prev, GRADES.easy, now).intervalDays;
    expect(hard).toBeGreaterThanOrEqual(10);
    expect(good).toBe(25);
    expect(easy).toBeGreaterThan(good);
    expect(nextState(prev, GRADES.good, now).reps).toBe(4);
  });

  it("recognises only grades 0 to 3", () => {
    for (const g of [0, 1, 2, 3]) expect(isGrade(g)).toBe(true);
    for (const g of [-1, 4, 1.5, "2", null, undefined, NaN]) expect(isGrade(g)).toBe(false);
  });
});
