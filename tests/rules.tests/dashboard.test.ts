import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/db/schema";
import type { MyEvent } from "@/lib/events/rules";
import { NEXT_UP_LIMIT, nextUpHref, pickNextUp } from "@/lib/dashboard/rules";

function item(id: string, overrides: Partial<MyEvent> = {}, cancelledAt: Date | null = null): MyEvent {
  return {
    event: { id, cancelledAt } as EventRow,
    role: { kind: "hosting" },
    isFinished: false,
    ...overrides,
  };
}

describe("pickNextUp", () => {
  it("keeps upcoming, not-cancelled events in order, up to the limit", () => {
    const items = [
      item("a"),
      item("cancelled", {}, new Date()),
      item("b"),
      item("c"),
      item("d"),
      item("e"),
      item("done", { isFinished: true }),
    ];
    expect(pickNextUp(items).map((entry) => entry.event.id)).toEqual(["a", "b", "c", "d"]);
    expect(NEXT_UP_LIMIT).toBe(4);
  });

  it("is empty when nothing is coming up", () => {
    expect(pickNextUp([item("done", { isFinished: true })])).toEqual([]);
  });
});

describe("nextUpHref", () => {
  it("sends hosts to manage, confirmed guests to their ticket and held guests to the event", () => {
    expect(nextUpHref(item("e1"))).toBe("/events/e1/manage");
    expect(nextUpHref(item("e1", { role: { kind: "booked", bookingId: "b1", spots: 1, status: "confirmed" } }))).toBe(
      "/tickets/b1",
    );
    expect(nextUpHref(item("e1", { role: { kind: "booked", bookingId: "b1", spots: 1, status: "pending" } }))).toBe(
      "/events/e1",
    );
  });
});
