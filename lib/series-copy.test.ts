import { expect, it } from "vitest";
import { describePattern } from "@/lib/series-copy";
import type { SeriesPattern } from "@/lib/series/rules";

const weekly: SeriesPattern = { repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, startsOn: "2026-12-22", endsOn: null, maxDates: null };

it.each([
  [weekly, "Every Tuesday and Thursday"],
  [{ ...weekly, weekdays: [1, 2, 3, 4, 5, 6, 7], maxDates: 20 }, "Every day, 20 dates"],
  [{ ...weekly, weekdays: [1], intervalWeeks: 2, endsOn: "2027-03-05" }, "Every 2 weeks on Monday, until Mar 5, 2027"],
  [{ ...weekly, repeats: "monthly" as const, intervalWeeks: null, weekdays: [6], monthWeek: 5 }, "Last Saturday of every month"],
])("says in words how it repeats: %#", (pattern, words) => {
  expect(describePattern(pattern, "en")).toBe(words);
});

it("does so in Amharic", () => {
  expect(describePattern(weekly, "am")).toMatch(/^በየሳምንቱ ማክሰኞ.*ሐሙስ$/);
});
