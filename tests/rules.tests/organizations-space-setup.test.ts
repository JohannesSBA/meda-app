// @vitest-environment node
import { describe, expect, it } from "vitest";
import { everyDay, hoursRuns, isSameEveryDay, minutesToTime, parseClosure, parsePlace, parseSpaceSetup, timeToMinutes, typedHours } from "@/lib/organizations/space-setup-rules";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("the rate and opening hours", () => {
  it("reads each day, with 00:00 as the end of the day and empty days closed", () => {
    const parsed = parseSpaceSetup(form({ rate: "1500.50", "opens-1": "06:00", "closes-1": "00:00", "opens-7": "08:30", "closes-7": "21:15" }));
    const hours = [
      { weekday: 1, opensMinute: 360, closesMinute: 1440 },
      { weekday: 7, opensMinute: 510, closesMinute: 1275 },
    ];
    expect(parsed).toEqual({ ok: true, setup: { hourlyRateSantim: 150_050, hours } });
    expect(typedHours(hours)[1]).toEqual({ opens: "06:00", closes: "00:00" });
    expect(typedHours(hours)[2]).toEqual({ opens: "", closes: "" });
  });

  it("takes an empty form as nothing set", () => {
    expect(parseSpaceSetup(form({}))).toEqual({ ok: true, setup: { hourlyRateSantim: null, hours: [] } });
  });

  it.each(["0", "-5", "abc", "1.234", "100001"])("refuses %s as a rate", (rate) => {
    expect(parseSpaceSetup(form({ rate }))).toMatchObject({ ok: false, errors: { rate: "invalid" }, values: { rate } });
  });

  it("says which days are half filled in or close too early, and keeps what was typed", () => {
    const parsed = parseSpaceSetup(form({ "opens-2": "08:00", "opens-3": "10:00", "closes-3": "10:00", "opens-4": "25:00", "closes-4": "12:00" }));
    expect(parsed).toMatchObject({ ok: false, errors: { hours: { 2: "half", 3: "order", 4: "half" } }, values: { hours: { 3: { opens: "10:00", closes: "10:00" } } } });
  });

  it("turns times into minutes and back", () => {
    expect([timeToMinutes("00:00"), timeToMinutes("23:45"), timeToMinutes("24:00"), timeToMinutes("")]).toEqual([0, 1425, null, null]);
    expect([minutesToTime(0), minutesToTime(1425), minutesToTime(1440)]).toEqual(["00:00", "23:45", "00:00"]);
  });
});

describe("a closure", () => {
  const NOW = new Date("2026-12-24T09:00:00Z");
  const good = { reason: " New   turf ", fromDate: "2026-12-24", fromTime: "08:00", toDate: "2026-12-26", toTime: "18:00" };

  it("may have started already, in Addis Ababa time", () => {
    expect(parseClosure(form(good), NOW)).toMatchObject({ ok: true, closure: { reason: "New turf", startsAt: new Date("2026-12-24T05:00:00Z"), endsAt: new Date("2026-12-26T15:00:00Z") } });
  });

  it.each([
    [{ reason: " " }, "reason-required"],
    [{ reason: "x".repeat(61) }, "reason-too-long"],
    [{ fromDate: "2026-02-30" }, "start-invalid"],
    [{ toTime: "" }, "end-invalid"],
    [{ toDate: "2026-12-24", toTime: "08:00" }, "order"],
    [{ fromDate: "2026-12-20", toDate: "2026-12-21" }, "past"],
    [{ toDate: "2028-01-01" }, "too-long"],
  ])("refuses %j", (change, reason) => {
    expect(parseClosure(form({ ...good, ...change }), NOW)).toMatchObject({ ok: false, reason });
  });
});

it("needs an area and a pin for the venue", () => {
  expect(parsePlace(form({ area: "Bole", latitude: "8.99", longitude: "38.78" }))).toMatchObject({ ok: true, place: { area: "Bole", latitude: 8.99, longitude: 38.78 } });
  expect(parsePlace(form({ area: "", latitude: "91", longitude: "38" }))).toMatchObject({ ok: false, errors: { area: "required", pin: "required" } });
  expect(parsePlace(form({ area: "x".repeat(41), latitude: "8", longitude: "38" }))).toMatchObject({ ok: false, errors: { area: "too-long" } });
});

it("puts days in a row with the same hours together (MED-77)", () => {
  const day = (weekday: number, closesMinute = 1320) => ({ weekday, opensMinute: 480, closesMinute });
  const run = { opensMinute: 480, closesMinute: 1320 };
  expect(hoursRuns([1, 2, 3, 4, 5, 6, 7].map((weekday) => day(weekday)))).toEqual([{ ...run, from: 1, to: 7 }]);
  // Closed on Thursday, longer on Saturday.
  expect(hoursRuns([day(1), day(2), day(3), day(5), day(6, 1440), day(7)])).toEqual([
    { ...run, from: 1, to: 3 },
    { ...run, from: 5, to: 5 },
    { ...run, closesMinute: 1440, from: 6, to: 6 },
    { ...run, from: 7, to: 7 },
  ]);
  expect(hoursRuns([])).toEqual([]);
});

it("knows when every day has the same hours", () => {
  const same = everyDay({ opens: "08:00", closes: "22:00" });
  expect(isSameEveryDay(same)).toBe(true);
  expect(isSameEveryDay({ ...same, 7: { opens: "", closes: "" } })).toBe(false);
});
