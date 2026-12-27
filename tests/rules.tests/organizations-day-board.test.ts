import { describe, expect, it } from "vitest";
import { boardHours, firstFree, pitchDay } from "@/lib/organizations/day-board";

/** Friday 25 December 2026 in Addis Ababa. */
const dayStart = new Date("2026-12-24T21:00:00Z");
const EARLIER = new Date("2026-12-20T00:00:00Z");
const at = (time: string) => new Date(`2026-12-25T${time}:00+03:00`);
const friday = { weekday: 5, opensMinute: 16 * 60, closesMinute: 21 * 60 };
const day = (input: Partial<Parameters<typeof pitchDay<{ startsAt: Date; durationMinutes: number }>>[0]> = {}) => pitchDay({ dayStart, weekday: 5, hours: [friday], events: [], closures: [], now: EARLIER, ...input });
const free = (result: ReturnType<typeof day>) => result.blocks.flatMap((block) => (block.kind === "free" ? [[block.from / 60, block.to / 60, block.minutes]] : []));

describe("a pitch's day", () => {
  it("offers every open hour", () => {
    expect(day().open).toEqual({ from: 960, to: 1260 });
    expect(free(day())).toEqual([[16, 17, 60], [17, 18, 60], [18, 19, 60], [19, 20, 60], [20, 21, 60]]);
  });

  it("offers what is left around events and closures, in order", () => {
    const event = { startsAt: at("17:30"), durationMinutes: 60 };
    const result = day({ events: [event], closures: [{ reason: "Lights", startsAt: at("20:00"), endsAt: at("23:00") }] });
    expect(result.blocks.map(({ kind, from }) => [kind, from / 60])).toEqual([["free", 16], ["free", 17], ["event", 17.5], ["free", 18.5], ["free", 19], ["closed", 20]]);
    // Half an hour fits before the event; an hour fits from 6:30 PM until the closure.
    expect(free(result)).toEqual([[16, 17, 60], [17, 17.5, 30], [18.5, 19, 60], [19, 20, 60]]);
  });

  it("leaves out scraps under half an hour, and hours that are over", () => {
    expect(free(day({ events: [{ startsAt: at("16:15"), durationMinutes: 90 }], now: at("18:00") }))).toEqual([[18, 19, 60], [19, 20, 60], [20, 21, 60]]);
    expect(free(day({ now: at("18:20") }))[0]).toEqual([18, 19, 60]);
    expect(free(day({ now: at("23:00") }))).toEqual([]);
  });

  it("cuts what runs over midnight at the day's edges", () => {
    const overnight = [{ startsAt: new Date("2026-12-24T20:00:00Z"), durationMinutes: 120 }, { startsAt: at("23:00"), durationMinutes: 120 }];
    expect(day({ events: overnight }).blocks.filter(({ kind }) => kind === "event").map(({ from, to }) => [from / 60, to / 60])).toEqual([[0, 1], [23, 24]]);
  });

  it("is closed on a weekday without hours, but open while no hours are set at all", () => {
    expect(day({ hours: [{ ...friday, weekday: 1 }] })).toEqual({ open: null, blocks: [] });
    expect(day({ hours: [] }).open).toEqual({ from: 360, to: 1440 });
  });
});

describe("the next free hour (MED-80)", () => {
  const busy = day({ events: [{ startsAt: at("16:00"), durationMinutes: 60 }] });

  it("is the earliest on any pitch that hasn't started yet", () => {
    expect(firstFree([busy, day()], 0)).toMatchObject({ pitch: day(), from: 960, minutes: 60 });
    expect(firstFree([busy, day()], 961)).toMatchObject({ pitch: busy, from: 1020 });
  });

  it("is none on a full or closed day", () => {
    expect(firstFree([day({ hours: [{ ...friday, weekday: 1 }] })], 0)).toBeNull();
    expect(firstFree([day()], 1260)).toBeNull();
  });
});

describe("the hours the board covers", () => {
  it("are every pitch's, and anything outside them", () => {
    expect(boardHours([day(), day({ events: [{ startsAt: at("07:30"), durationMinutes: 60 }] })])).toEqual({ from: 7, to: 21 });
    expect(boardHours([day({ hours: [{ ...friday, weekday: 1 }] })])).toEqual({ from: 8, to: 20 });
  });
});
