import { describe, expect, it } from "vitest";
import { parseRepeatingEvent } from "@/lib/series/form";

// A Tuesday, 15:00 in Addis Ababa.
const NOW = new Date("2026-12-22T12:00:00Z");
const EVENT = { title: "Weeknight 5-a-side", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: "8.99", longitude: "38.78", date: "2026-12-22", time: "18:00", durationMinutes: "90", priceEtb: "0", capacity: "10" };

function parse(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...EVENT, ...fields })) for (const one of [value].flat()) data.append(key, one);
  return parseRepeatingEvent(data, NOW);
}

describe("a partner's new event", () => {
  it("doesn't repeat unless asked, whatever else is sent", () => {
    for (const fields of [{} as Record<string, string>, { repeats: "no", weekdays: "2", ends: "on" }, { repeats: "daily" }]) {
      expect(parse(fields)).toMatchObject({ ok: true, input: { startsAt: new Date("2026-12-22T15:00:00Z") }, repeats: undefined });
    }
  });

  it("every Tuesday and Thursday without end", () => {
    expect(parse({ repeats: "weekly", intervalWeeks: "1", weekdays: ["4", "2", "9"] })).toMatchObject({
      ok: true,
      repeats: { repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, startsOn: "2026-12-22", endsOn: null, maxDates: null },
    });
  });

  it("the last Saturday of the month until a day, with the first of them as the event", () => {
    expect(parse({ repeats: "monthly", monthWeek: "5", monthDay: "6", ends: "on", endsOn: "2027-03-31", maxDates: "5" })).toMatchObject({
      ok: true,
      input: { startsAt: new Date("2026-12-26T15:00:00Z") },
      repeats: { repeats: "monthly", intervalWeeks: null, weekdays: [6], monthWeek: 5, startsOn: "2026-12-22", endsOn: "2027-03-31", maxDates: null },
    });
  });

  it("only its first date has to be ahead: this morning is over, but Thursday isn't", () => {
    expect(parse({ time: "08:00" })).toMatchObject({ ok: false, state: { errors: { date: expect.any(String) } } });
    expect(parse({ time: "08:00", repeats: "weekly", weekdays: "2" })).toMatchObject({ ok: false, state: { errors: { date: expect.any(String) }, values: { date: "2026-12-22" } } });
    expect(parse({ time: "08:00", repeats: "weekly", weekdays: "4" })).toMatchObject({ ok: true, input: { startsAt: new Date("2026-12-24T05:00:00Z") } });
  });

  it.each([
    [{ repeats: "weekly" }, "weekdays"],
    [{ repeats: "weekly", weekdays: "2", ends: "on", endsOn: "2026-02-30" }, "endsOn"],
    [{ repeats: "weekly", weekdays: "4", ends: "on", endsOn: "2026-12-23" }, "endsOn"],
    [{ repeats: "monthly", ends: "after", maxDates: "1" }, "maxDates"],
    [{ repeats: "monthly", ends: "after", maxDates: "201" }, "maxDates"],
    [{ repeats: "monthly", ends: "after", maxDates: "2.5" }, "maxDates"],
  ])("refuses %o on %s and keeps what was typed", (fields, field) => {
    expect(parse(fields)).toMatchObject({ ok: false, state: { errors: {}, values: { title: EVENT.title, date: EVENT.date }, repeat: { values: { repeats: fields.repeats }, errors: { [field]: expect.any(String) } } } });
  });

  it("shows what is wrong with the event and with how it repeats together", () => {
    expect(parse({ title: "", date: "", repeats: "weekly" })).toMatchObject({ ok: false, state: { errors: { title: expect.any(String), date: expect.any(String) }, repeat: { errors: { weekdays: expect.any(String) } } } });
  });
});
