import { describe, expect, it } from "vitest";
import { isLeftOver, isSamePattern, LAST_WEEK, patternFrom, seriesDates, type SeriesPattern } from "@/lib/series/rules";

// 2026-12-22 is a Tuesday.
const TODAY = "2026-12-22";
const weekly: SeriesPattern = { repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, startsOn: TODAY, endsOn: null, maxDates: null };
const monthly: SeriesPattern = { ...weekly, repeats: "monthly", intervalWeeks: null, weekdays: [6], monthWeek: 1 };

describe("weekly dates", () => {
  it("every Tuesday and Thursday, for the next 12 weeks", () => {
    const dates = seriesDates(weekly, TODAY);
    expect(dates.slice(0, 5)).toEqual(["2026-12-22", "2026-12-24", "2026-12-29", "2026-12-31", "2027-01-05"]);
    expect(dates).toHaveLength(25);
    expect(dates.at(-1)).toBe("2027-03-16");
  });

  it("starts on the first matching day, whatever order the days come in", () => {
    expect(seriesDates({ ...weekly, weekdays: [4, 1], startsOn: "2026-12-23", maxDates: 3 }, TODAY)).toEqual(["2026-12-24", "2026-12-28", "2026-12-31"]);
  });

  it("counts every second week from the week of the first date", () => {
    expect(seriesDates({ ...weekly, intervalWeeks: 2, maxDates: 4 }, TODAY)).toEqual(["2026-12-22", "2026-12-24", "2027-01-05", "2027-01-07"]);
    // Monday is already over in the week it starts, so the first Monday is next week and the count begins there.
    expect(seriesDates({ ...weekly, intervalWeeks: 2, weekdays: [1], maxDates: 2 }, TODAY)).toEqual(["2026-12-28", "2027-01-11"]);
  });

  it("includes Sunday as the last day of the week", () => {
    expect(seriesDates({ ...weekly, weekdays: [7, 1], intervalWeeks: 2, maxDates: 3 }, TODAY)).toEqual(["2026-12-27", "2027-01-04", "2027-01-10"]);
  });
});

describe("monthly dates", () => {
  it("the first Saturday, the last Saturday, and never one before the start", () => {
    expect(seriesDates(monthly, TODAY)).toEqual(["2027-01-02", "2027-02-06", "2027-03-06"]);
    expect(seriesDates({ ...monthly, monthWeek: LAST_WEEK }, TODAY)).toEqual(["2026-12-26", "2027-01-30", "2027-02-27"]);
  });

  it("the last one is the fifth in a month that has five", () => {
    expect(seriesDates({ ...monthly, weekdays: [4], monthWeek: LAST_WEEK, maxDates: 2 }, TODAY)).toEqual(["2026-12-31", "2027-01-28"]);
    expect(seriesDates({ ...monthly, weekdays: [7], monthWeek: 4, maxDates: 1 }, TODAY)).toEqual(["2026-12-27"]);
  });
});

describe("where it ends", () => {
  it("includes the end day itself, and is empty when nothing fits", () => {
    expect(seriesDates({ ...weekly, endsOn: "2026-12-29" }, TODAY)).toEqual(["2026-12-22", "2026-12-24", "2026-12-29"]);
    expect(seriesDates({ ...monthly, endsOn: "2027-01-01" }, TODAY)).toEqual([]);
  });

  it("makes only the first date of a series that starts far ahead", () => {
    expect(seriesDates({ ...weekly, startsOn: "2027-06-01" }, TODAY)).toEqual(["2027-06-01"]);
  });

  it("counts from the start of the series, not from today", () => {
    expect(seriesDates({ ...weekly, startsOn: "2026-12-01", maxDates: 7 }, TODAY).at(-1)).toBe(TODAY);
  });
});

it("refuses a pattern without days, weeks or a week of the month", () => {
  expect(() => seriesDates({ ...weekly, weekdays: [] }, TODAY)).toThrow(RangeError);
  expect(() => seriesDates({ ...weekly, intervalWeeks: null }, TODAY)).toThrow(RangeError);
  expect(() => seriesDates({ ...monthly, monthWeek: null }, TODAY)).toThrow(RangeError);
});

describe("the rest of a series from one of its dates (MED-54)", () => {
  it("makes the same dates from there on, counting only the ones left", () => {
    for (const pattern of [weekly, { ...weekly, intervalWeeks: 2, maxDates: 7 }, { ...weekly, endsOn: "2027-01-31" }, { ...monthly, maxDates: 3 }]) {
      const dates = seriesDates(pattern, TODAY);
      expect(seriesDates(patternFrom(pattern, dates[1]), TODAY)).toEqual(dates.slice(1));
    }
    expect(patternFrom({ ...weekly, maxDates: 6 }, "2026-12-29").maxDates).toBe(4);
  });

  it("is the same whatever order its days come in, until a day or the end changes", () => {
    expect(isSamePattern(weekly, { ...weekly, weekdays: [4, 2] })).toBe(true);
    for (const other of [{ weekdays: [2] }, { intervalWeeks: 2 }, { maxDates: 5 }, { endsOn: "2027-01-31" }]) expect(isSamePattern(weekly, { ...weekly, ...other })).toBe(false);
  });

  it("a date after the series ended is left over", () => {
    expect(isLeftOver({ endsOn: "2026-12-28" }, "2026-12-29")).toBe(true);
    expect(isLeftOver({ endsOn: "2026-12-28" }, "2026-12-28")).toBe(false);
    expect(isLeftOver({ endsOn: null }, "2026-12-29")).toBe(false);
  });
});
