import { describe, expect, it } from "vitest";
import { categoryOf, isEventKind } from "@/lib/events/categories";
import { SAMPLE_EVENTS } from "@/lib/sample-events";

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
