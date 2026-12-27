import { describe, expect, it } from "vitest";
import { eventsHref, hasChoices, hasDates, parseEventsFilter, parseView } from "@/lib/organizations/event-filter";

const SERIES = "00000000-0000-4000-8000-000000000001";
const PITCH = "00000000-0000-4000-8000-000000000002";
const EVERYTHING = { view: "past", q: "late bole", from: "2026-12-01", to: "2026-12-31", kind: "5-a-side", series: SERIES, pitch: PITCH, status: "cancelled" };

describe("the event list's filter", () => {
  it("reads every part from the address and writes it back", () => {
    const filter = parseEventsFilter(EVERYTHING);
    expect(filter).toEqual({ view: "past", query: "late bole", from: "2026-12-01", to: "2026-12-31", kind: "5-a-side", seriesId: SERIES, spaceId: PITCH, state: "cancelled" });
    const href = eventsHref("/list", { ...filter, page: 3 });
    expect(Object.fromEntries(new URL(href, "http://localhost").searchParams)).toEqual({ ...EVERYTHING, page: "3" });
  });

  it("leaves out empty fields and what can't be a choice", () => {
    const empty = parseEventsFilter({});
    expect(parseEventsFilter({ q: "", from: "", to: "", kind: "", series: "", pitch: "", status: "" })).toEqual(empty);
    expect(parseEventsFilter({ view: "all", from: "2026-02-30", to: "soon", kind: "Chess boxing", series: "someone's", pitch: "1", status: ["on"] })).toEqual(empty);
    expect(eventsHref("/list", empty)).toBe("/list");
    expect(parseView(["past"])).toBe("upcoming");
  });

  it("puts dates given the wrong way round in order", () => {
    expect(parseEventsFilter({ from: "2026-12-31", to: "2026-12-01" })).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("knows when dates or other choices narrow the list, apart from the words and the view", () => {
    expect(hasChoices(parseEventsFilter({ q: "bole", view: "past" }))).toBe(false);
    for (const params of [{ from: "2026-12-01" }, { to: "2026-12-01" }, { kind: "5-a-side" }, { series: SERIES }, { pitch: PITCH }, { status: "on" }]) expect(hasChoices(parseEventsFilter(params))).toBe(true);
    expect([hasDates({ from: null, to: "2026-12-01" }), hasDates({ from: null, to: null })]).toEqual([true, false]);
  });
});
