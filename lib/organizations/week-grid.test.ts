import { describe, expect, it } from "vitest";
import { hoursShown, placeDay } from "@/lib/organizations/week-grid";

/** An event on December 23 at a time in Addis Ababa. */
const game = (name: string, time: string, durationMinutes = 60) => ({ name, startsAt: new Date(`2026-12-23T${time}:00+03:00`), durationMinutes });
const lanes = (events: ReturnType<typeof game>[]) => placeDay(events).map(({ event, lane, lanes: of }) => `${event.name} ${lane + 1}/${of}`);

describe("the week grid", () => {
  it("places an event by its minutes from midnight in Addis Ababa", () => {
    expect(placeDay([game("A", "18:30", 90)])).toEqual([{ event: game("A", "18:30", 90), from: 1110, to: 1200, lane: 0, lanes: 1 }]);
    expect(placeDay([])).toEqual([]);
  });

  it("puts events that overlap side by side, and gives the others the whole width", () => {
    expect(lanes([game("A", "08:00"), game("B", "09:00"), game("C", "09:30"), game("D", "11:00")])).toEqual(["A 1/1", "B 1/2", "C 2/2", "D 1/1"]);
    expect(lanes([game("A", "18:00"), game("B", "18:00"), game("C", "18:00")])).toEqual(["A 1/3", "B 2/3", "C 3/3"]);
  });

  it("reuses a lane that is free again while a longer event still runs", () => {
    expect(lanes([game("Long", "08:00", 240), game("B", "08:00"), game("C", "09:00"), game("D", "10:00")])).toEqual(["Long 1/2", "B 2/2", "C 2/2", "D 2/2"]);
  });

  it("draws a very short event tall enough to read, and nothing over it", () => {
    expect(placeDay([game("Short", "10:00", 15), game("Next", "10:15")]).map(({ from, to, lanes: of }) => [from, to, of])).toEqual([
      [600, 630, 2],
      [615, 675, 2],
    ]);
  });

  it("stops at midnight", () => {
    expect(placeDay([game("Night", "23:00", 180), game("Last", "23:50")]).map(({ from, to }) => [from, to])).toEqual([
      [1380, 1440],
      [1410, 1440],
    ]);
  });

  it("shows the usual hours, and more when an event needs them", () => {
    expect(hoursShown([])).toEqual({ from: 8, to: 20 });
    expect(hoursShown(placeDay([game("Early", "05:30"), game("Late", "20:15")]))).toEqual({ from: 5, to: 22 });
    expect(hoursShown(placeDay([game("Midday", "12:00")]))).toEqual({ from: 8, to: 20 });
  });
});
