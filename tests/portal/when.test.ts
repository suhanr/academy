import { describe, expect, it } from "vitest";
import { friendlyAgo, friendlyTime } from "@/server/portal/when";

const at = (iso: string) => new Date(`${iso}+06:00`);
const now = at("2026-12-28T10:00:00"); // a Monday in Dhaka

describe("friendlyTime", () => {
  it("names the day and the part of the day in Bangla", () => {
    expect(friendlyTime(at("2026-12-28T20:00:00"), "bn", now)).toBe("আজ, রাত ৮টা");
    expect(friendlyTime(at("2026-12-29T09:30:00"), "bn", now)).toBe("আগামীকাল, সকাল ৯:৩০");
    expect(friendlyTime(at("2027-01-01T15:00:00"), "bn", now)).toBe("শুক্রবার, বিকাল ৩টা");
    expect(friendlyTime(at("2027-01-09T00:15:00"), "bn", now)).toBe("৯ জানুয়ারি, রাত ১২:১৫");
  });

  it("does the same in English", () => {
    expect(friendlyTime(at("2027-01-01T20:00:00"), "en", now)).toBe("Friday, 8:00 PM");
    expect(friendlyTime(at("2026-12-28T20:00:00"), "en", now)).toBe("Today, 8:00 PM");
  });
});

describe("friendlyAgo", () => {
  it("counts calendar days in Dhaka", () => {
    expect(friendlyAgo(at("2026-12-28T00:10:00"), "bn", now)).toBe("আজ");
    expect(friendlyAgo(at("2026-12-27T23:50:00"), "bn", now)).toBe("গতকাল");
    expect(friendlyAgo(at("2026-12-23T12:00:00"), "bn", now)).toBe("৫ দিন আগে");
    expect(friendlyAgo(at("2026-10-01T12:00:00"), "en", now)).toBe("Oct 1, 2026");
  });
});
