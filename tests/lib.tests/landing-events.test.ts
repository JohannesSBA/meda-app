import { categoryOf, isEventKind } from "@/lib/events/categories";
import { describe, expect, it } from "vitest";
import type { EventListing } from "@/lib/events/rules";
import { getLandingEvents } from "@/lib/landing-events";
import { FEATURED_EVENT_ID, SAMPLE_EVENTS } from "@/lib/sample-events";

describe("getLandingEvents", () => {
  it("picks the earliest event as next and the following three as later", () => {
    const { next, later } = getLandingEvents();
    const sorted = [...SAMPLE_EVENTS].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    expect(next.id).toBe(sorted[0]?.id);
    expect(later.map((e) => e.id)).toEqual(sorted.slice(1, 4).map((e) => e.id));
  });

  it("features the chosen event", () => {
    expect(getLandingEvents().featured.id).toBe(FEATURED_EVENT_ID);
  });

  it("falls back to the next event when the featured id is missing", () => {
    const events = SAMPLE_EVENTS.slice(0, 2);
    const result = getLandingEvents(events, "does-not-exist");
    expect(result.featured).toBe(result.next);
  });

  it("covers every event in the day groups", () => {
    const count = getLandingEvents().days.reduce((n, day) => n + day.events.length, 0);
    expect(count).toBe(SAMPLE_EVENTS.length);
  });

  it("throws when there are no events", () => {
    expect(() => getLandingEvents([] as EventListing[])).toThrow();
  });
});

describe("SAMPLE_EVENTS", () => {
  it("has unique ids and sane numbers", () => {
    const ids = SAMPLE_EVENTS.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const event of SAMPLE_EVENTS) {
      expect(Number.isInteger(event.priceSantim)).toBe(true);
      expect(event.spotsLeft).toBeLessThanOrEqual(event.capacity);
      expect(event.spotsLeft).toBeGreaterThanOrEqual(0);
      expect(Number.isNaN(Date.parse(event.startsAt))).toBe(false);
      expect(isEventKind(event.kind), event.kind).toBe(true);
    }
  });

  it("shows several kinds of event, not one sport (issue #47)", () => {
    const categories = new Set(SAMPLE_EVENTS.map((event) => categoryOf(event.kind).id));
    expect(categories.size).toBeGreaterThanOrEqual(4);
  });
});
