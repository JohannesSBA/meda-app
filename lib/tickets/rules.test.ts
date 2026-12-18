import { describe, expect, it } from "vitest";
import { checkInCounts, decideCheckIn } from "@/lib/tickets/rules";

const at = new Date("2026-12-19T13:05:00Z");

describe("decideCheckIn", () => {
  it("checks in a confirmed booking for this event, and says when it was already used", () => {
    expect(decideCheckIn({ eventId: "e", status: "confirmed", checkedInAt: null }, "e")).toEqual({ ok: true, alreadyAt: null });
    expect(decideCheckIn({ eventId: "e", status: "confirmed", checkedInAt: at }, "e")).toEqual({ ok: true, alreadyAt: at });
  });
  it("refuses unknown, other-event and unconfirmed bookings", () => {
    expect(decideCheckIn(null, "e")).toEqual({ ok: false, reason: "not-found" });
    expect(decideCheckIn({ eventId: "x", status: "confirmed", checkedInAt: null }, "e")).toEqual({ ok: false, reason: "other-event" });
    expect(decideCheckIn({ eventId: "e", status: "pending", checkedInAt: null }, "e")).toEqual({ ok: false, reason: "not-confirmed" });
    expect(decideCheckIn({ eventId: "e", status: "cancelled", checkedInAt: null }, "e")).toEqual({ ok: false, reason: "not-confirmed" });
  });
});

describe("checkInCounts", () => {
  it("adds up booked and arrived spots", () => {
    expect(checkInCounts([{ spots: 2, checkedInAt: at }, { spots: 3, checkedInAt: null }])).toEqual({ booked: 5, arrived: 2 });
    expect(checkInCounts([])).toEqual({ booked: 0, arrived: 0 });
  });
});
