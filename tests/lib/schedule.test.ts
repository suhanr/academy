import { describe, expect, it } from "vitest";
import { classTimes, describeWeekly, isWeekly, weeklyTime } from "@/lib/schedule";

const SAT_9PM = weeklyTime(6, 21, 0);
const TUE_9PM = weeklyTime(2, 21, 0);
const iso = (d: Date[]) => d.map((x) => x.toISOString());

describe("classTimes", () => {
  it("starts on the first matching day on or after the given day, on the clock of Bangladesh", () => {
    // 2027-01-01 is a Friday.
    expect(iso(classTimes([TUE_9PM, SAT_9PM], new Date("2027-01-01"), 3))).toEqual(["2027-01-02T15:00:00.000Z", "2027-01-05T15:00:00.000Z", "2027-01-09T15:00:00.000Z"]);
  });
  it("counts the start day itself", () => {
    expect(iso(classTimes([SAT_9PM], new Date("2027-01-02"), 1))).toEqual(["2027-01-02T15:00:00.000Z"]);
  });
  it("gets the day right for a class before six in the morning, which is the day before in UTC", () => {
    expect(iso(classTimes([weeklyTime(6, 5, 30)], new Date("2027-01-01"), 1))).toEqual(["2027-01-01T23:30:00.000Z"]);
  });
  it("goes on strictly after a given moment", () => {
    expect(iso(classTimes([SAT_9PM, TUE_9PM], new Date("2027-01-01"), 1, new Date("2027-01-02T15:00:00Z")))).toEqual(["2027-01-05T15:00:00.000Z"]);
  });
  it("allows two classes on one day and gives nothing without weekly times", () => {
    expect(classTimes([SAT_9PM, weeklyTime(6, 10, 0)], new Date("2027-01-02"), 2).map((d) => d.toISOString())).toEqual(["2027-01-02T04:00:00.000Z", "2027-01-02T15:00:00.000Z"]);
    expect(classTimes([], new Date("2027-01-01"), 4)).toEqual([]);
  });
});

describe("describeWeekly", () => {
  it("says the time once when it is the same on every day, Saturday first", () => {
    expect(describeWeekly([TUE_9PM, SAT_9PM], "bn")).toBe("শনিবার ও মঙ্গলবার, রাত ৯টা");
    expect(describeWeekly([TUE_9PM, SAT_9PM], "en")).toBe("Saturday and Tuesday, 9:00 PM");
  });
  it("gives each day its own time when they differ", () => {
    expect(describeWeekly([weeklyTime(5, 10, 0), TUE_9PM], "bn")).toBe("মঙ্গলবার রাত ৯টা ও শুক্রবার সকাল ১০টা");
  });
});

it("isWeekly refuses what is not a time of the week", () => {
  expect([isWeekly([]), isWeekly([-1]), isWeekly([7 * 1440]), isWeekly([0]), isWeekly([1.5])]).toEqual([false, false, false, true, false]);
});
