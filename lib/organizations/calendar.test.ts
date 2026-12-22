import { describe, expect, it } from "vitest";
import { addDays, addMonths, dayStart, monthWeeks, parseDay, parseMonth } from "@/lib/organizations/calendar";

// Already January in Addis Ababa.
const NOW = new Date("2026-12-31T22:00:00Z");

describe("the partner calendar's dates", () => {
  it("reads a real month or day from the address, and falls back for anything else", () => {
    expect(parseMonth("2026-02", NOW)).toBe("2026-02");
    expect(parseMonth(["2026-03", "2026-04"], NOW)).toBe("2026-03");
    for (const value of [undefined, "", "2026-13", "soon", "2026-2"]) expect(parseMonth(value, NOW)).toBe("2027-01");
    expect(parseDay("2028-02-29")).toBe("2028-02-29");
    for (const value of [undefined, "2026-02-29", "today"]) expect(parseDay(value)).toBeNull();
  });

  it("starts a day at midnight in Addis Ababa, and steps over year ends", () => {
    expect(dayStart("2027-01-01")).toEqual(new Date("2026-12-31T21:00:00Z"));
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
  });

  it("lays a month out in whole weeks from Monday", () => {
    const december = monthWeeks("2026-12");
    expect(december).toHaveLength(5);
    expect(december[0]).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(december[4].at(-1)).toBe("2027-01-03");
    // February 2027 starts on a Monday and fits in four weeks exactly.
    expect(monthWeeks("2027-02")).toHaveLength(4);
  });
});
