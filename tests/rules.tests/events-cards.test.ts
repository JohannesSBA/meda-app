import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/db/schema";
import { toEventCardBatch } from "@/lib/events/cards";

const event = {
  id: "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab",
  title: "Entoto run",
  kind: "Group run",
  venue: "Entoto Park gate",
  area: "Gullele",
  startsAt: new Date("2026-12-19T04:00:00Z"),
  durationMinutes: 60,
  priceSantim: 0,
  organizerId: "host",
  reviewFlags: ["many-paid-events"],
} as unknown as EventRow;

describe("toEventCardBatch", () => {
  it("sends only what a card shows, never who runs the event or its flags", () => {
    const batch = toEventCardBatch({ items: [event], next: { startsAt: event.startsAt, id: event.id } }, new Map([[event.id, "/cover.webp"]]), new Map([[event.id, 7]]));
    expect(batch).toEqual({
      events: [
        {
          id: event.id,
          title: "Entoto run",
          kind: "Group run",
          venue: "Entoto Park gate",
          area: "Gullele",
          startsAt: "2026-12-19T04:00:00.000Z",
          durationMinutes: 60,
          priceSantim: 0,
          cover: "/cover.webp",
          going: 7,
        },
      ],
      next: `2026-12-19T04:00:00.000Z_${event.id}`,
    });
  });

  it("has no cover until the event does, nobody going until someone books, and no next at the end", () => {
    const batch = toEventCardBatch({ items: [event], next: null }, new Map());
    expect(batch.events[0].cover).toBeNull();
    expect(batch.events[0].going).toBe(0);
    expect(batch.next).toBeNull();
  });
});
