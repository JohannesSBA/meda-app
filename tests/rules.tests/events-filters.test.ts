import { describe, expect, it } from "vitest";
import { countFilters, eventFilterParams, hasFilters, kindsFor, NO_FILTERS, parseEventFilters, whenRange, type EventFilters } from "@/lib/events/filters";

const parse = (params: Record<string, string | string[]>) => parseEventFilters((name) => params[name]);

describe("parseEventFilters", () => {
  it("reads every filter from the URL", () => {
    expect(parse({ kind: "running", when: "weekend", price: "200", spots: "1" })).toEqual({
      kind: { category: "running" },
      when: "weekend",
      price: { maxEtb: 200 },
      hasSpots: true,
      city: null,
    });
    expect(parse({ kind: "Group run", when: "2026-12-25", price: "free" })).toEqual({
      kind: { kind: "Group run" },
      when: { date: "2026-12-25" },
      price: "free",
      hasSpots: false,
      city: null,
    });
  });

  it("is no filter at all for an empty URL", () => {
    expect(parse({})).toEqual(NO_FILTERS);
    expect(hasFilters(parse({}))).toBe(false);
  });

  it("ignores anything unknown or malformed instead of failing", () => {
    expect(parse({ kind: "chess boxing", when: "tomorrow", price: "cheap", spots: "yes" })).toEqual(NO_FILTERS);
    expect(parse({ when: "2026-02-30" }).when).toBeNull();
    expect(parse({ price: "-5" }).price).toBeNull();
    expect(parse({ price: "100001" }).price).toBeNull();
  });

  it("treats a price of 0 as free and takes the first of repeated values", () => {
    expect(parse({ price: "0" }).price).toBe("free");
    expect(parse({ price: ["500", "100"] }).price).toEqual({ maxEtb: 500 });
  });

  it("uses the form's date box only when a date was asked for", () => {
    expect(parse({ when: "date", date: "2026-12-25" }).when).toEqual({ date: "2026-12-25" });
    expect(parse({ when: "", date: "2026-12-25" }).when).toBeNull();
    expect(parse({ when: "today", date: "2026-12-25" }).when).toBe("today");
    expect(parse({ when: "date", date: "weekend" }).when).toBeNull();
    expect(parse({ when: "date" }).when).toBeNull();
  });

  it("knows the cities, and doesn't count one as a filter", () => {
    expect(parse({ city: "adama" }).city).toBe("adama");
    expect(parse({ city: "atlantis" }).city).toBeNull();
    expect(hasFilters(parse({ city: "adama" }))).toBe(false);
    expect(countFilters(parse({ city: "adama", price: "free", spots: "1" }))).toBe(2);
  });
});

describe("eventFilterParams", () => {
  it("writes back what parseEventFilters reads, leaving unset filters out", () => {
    const filters: EventFilters = { kind: { kind: "Group run" }, when: { date: "2026-12-25" }, price: { maxEtb: 500 }, hasSpots: true, city: "hawassa" };
    const params = eventFilterParams(filters);
    expect(params).toEqual([
      ["kind", "Group run"],
      ["when", "2026-12-25"],
      ["price", "500"],
      ["spots", "1"],
      ["city", "hawassa"],
    ]);
    expect(parse(Object.fromEntries(params))).toEqual(filters);
    expect(eventFilterParams(NO_FILTERS)).toEqual([]);
  });
});

describe("kindsFor", () => {
  it("is every type in a category, or the one type", () => {
    expect(kindsFor({ category: "running" })).toEqual(["Group run", "Long run", "Race", "Track session"]);
    expect(kindsFor({ kind: "Race" })).toEqual(["Race"]);
  });
});

describe("whenRange", () => {
  // Friday 18 December 2026, noon in Addis Ababa (UTC+3).
  const FRIDAY = new Date("2026-12-18T09:00:00Z");

  it("covers the whole Addis Ababa day for today and for a date", () => {
    expect(whenRange("today", FRIDAY)).toEqual({ from: new Date("2026-12-17T21:00:00Z"), to: new Date("2026-12-18T21:00:00Z") });
    expect(whenRange({ date: "2026-12-25" }, FRIDAY)).toEqual({ from: new Date("2026-12-24T21:00:00Z"), to: new Date("2026-12-25T21:00:00Z") });
  });

  it("is the coming Saturday and Sunday on a weekday", () => {
    expect(whenRange("weekend", FRIDAY)).toEqual({ from: new Date("2026-12-18T21:00:00Z"), to: new Date("2026-12-20T21:00:00Z") });
    expect(whenRange("weekend", new Date("2026-12-14T09:00:00Z"))).toEqual({ from: new Date("2026-12-18T21:00:00Z"), to: new Date("2026-12-20T21:00:00Z") });
  });

  it("is this weekend while it's on, by the Addis Ababa clock", () => {
    const thisWeekend = { from: new Date("2026-12-18T21:00:00Z"), to: new Date("2026-12-20T21:00:00Z") };
    // Saturday 00:30 in Addis Ababa, still Friday in UTC.
    expect(whenRange("weekend", new Date("2026-12-18T21:30:00Z"))).toEqual(thisWeekend);
    // Sunday 01:00 in Addis Ababa, still Saturday in UTC.
    expect(whenRange("weekend", new Date("2026-12-19T22:00:00Z"))).toEqual(thisWeekend);
    // Sunday evening.
    expect(whenRange("weekend", new Date("2026-12-20T17:00:00Z"))).toEqual(thisWeekend);
  });
});
