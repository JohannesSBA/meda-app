import { describe, expect, it } from "vitest";
import { EVENTS_BATCH, formatEventCursor, parseEventCursor, toEventBatch } from "@/lib/events/cursor";

const id = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";
const startsAt = new Date("2026-12-19T13:00:00.000Z");

describe("event cursor", () => {
  it("survives the trip through a URL", () => {
    expect(parseEventCursor(formatEventCursor({ startsAt, id }))).toEqual({ startsAt, id });
    expect(parseEventCursor([formatEventCursor({ startsAt, id }), "other"])).toEqual({ startsAt, id });
  });

  it.each([undefined, null, "", "2", id, `yesterday_${id}`, "2026-12-19T13:00:00.000Z_not-an-id", `2026-99-99T13:00:00.000Z_${id}`])("starts from the beginning for %s", (value) => {
    expect(parseEventCursor(value)).toBeNull();
  });
});

describe("toEventBatch", () => {
  const rows = (count: number) => Array.from({ length: count }, (_, index) => ({ id: String(index), startsAt: new Date(index) }));

  it("continues after its last event when there are more", () => {
    const batch = toEventBatch(rows(EVENTS_BATCH + 1));
    expect(batch.items).toHaveLength(EVENTS_BATCH);
    expect(batch.next).toEqual({ id: String(EVENTS_BATCH - 1), startsAt: new Date(EVENTS_BATCH - 1) });
  });

  it("ends when nothing follows", () => {
    expect(toEventBatch(rows(EVENTS_BATCH)).next).toBeNull();
    expect(toEventBatch(rows(0))).toEqual({ items: [], next: null });
  });
});
