import { describe, expect, it } from "vitest";
import { addDays, addMonths, dayStart, mondayOf, monthChoices, monthOfWeek, monthWeeks, parseDay, parseMonth, parseSpan, weekDays, weekOfMonth } from "@/lib/organizations/calendar";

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

  it("shows a week named by any of its days, a month, or else today (MED-56)", () => {
    expect(parseSpan({ week: "2026-12-23" }, NOW)).toEqual({ monday: "2026-12-21" });
    expect(parseSpan({ week: "2026-12-23", month: "2026-02" }, NOW)).toEqual({ monday: "2026-12-21" });
    expect(parseSpan({ week: "2026-13-01", month: "2026-02" }, NOW)).toEqual({ month: "2026-02" });
    expect(parseSpan({ month: "soon" }, NOW)).toEqual({ month: "2027-01" });
    expect(parseSpan({}, NOW)).toEqual({ day: "2027-01-01" });
  });

  it("keeps its place when switching between a week and a month", () => {
    expect(["2026-12-21", "2026-12-27", "2027-01-01"].map(mondayOf)).toEqual(["2026-12-21", "2026-12-21", "2026-12-28"]);
    expect(weekDays("2026-12-28")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    // Four of its seven days are in December.
    expect(monthOfWeek("2026-12-28")).toBe("2026-12");
    expect(monthOfWeek("2026-11-30")).toBe("2026-12");
    expect(weekOfMonth("2026-12", "2026-12-23")).toBe("2026-12-21");
    expect(weekOfMonth("2027-02", "2026-12-23")).toBe("2027-02-01");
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

describe("monthChoices", () => {
  it("offers the last year up to this month", () => {
    const months = monthChoices("2026-12", "2026-12");
    expect(months).toHaveLength(12);
    expect([months[0], months.at(-1)]).toEqual(["2026-12", "2026-01"]);
  });

  it("moves along with an older month, and keeps this month at the top", () => {
    const months = monthChoices("2025-03", "2026-12");
    expect(months.slice(0, 2)).toEqual(["2026-12", "2025-09"]);
    expect(months).toContain("2025-03");
    expect(months.at(-1)).toBe("2024-10");
  });
});
