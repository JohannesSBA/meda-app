import { describe, expect, it } from "vitest";
import { decideHandBooking, decideHandCancel } from "@/lib/bookings/hand-rules";

const NOW = new Date("2026-12-22T14:00:00Z");
/** Started an hour ago and ends in half an hour. */
const event = { startsAt: new Date("2026-12-22T13:00:00Z"), durationMinutes: 90, capacity: 10, cancelledAt: null, salesPausedAt: null, reviewHeldAt: null, hostBanned: false, partnerPaused: false };
const base = { event, taken: 4, held: 0, spots: 6, now: NOW };
const ENDED = new Date("2026-12-22T14:30:00Z");

describe("decideHandBooking", () => {
  it("fills the event, even one that has started, but never overfills it", () => {
    expect(decideHandBooking(base)).toEqual({ ok: true });
    expect(decideHandBooking({ ...base, spots: 7 })).toEqual({ ok: false, reason: "not-enough-spots", spotsLeft: 6 });
    expect(decideHandBooking({ ...base, taken: 12, spots: 1 })).toEqual({ ok: false, reason: "not-enough-spots", spotsLeft: 0 });
  });

  it.each([0, -1, 1.5, Number.NaN])("refuses %s spots", (spots) => {
    expect(decideHandBooking({ ...base, spots })).toMatchObject({ reason: "invalid-spots" });
  });

  it("stops once the event is over or cancelled", () => {
    expect(decideHandBooking({ ...base, now: ENDED })).toMatchObject({ reason: "ended" });
    expect(decideHandBooking({ ...base, event: { ...event, cancelledAt: NOW } })).toMatchObject({ reason: "cancelled" });
  });

  it.each([
    [{ partnerPaused: true }, "paused"],
    [{ salesPausedAt: NOW }, "on-hold"],
    [{ reviewHeldAt: NOW }, "on-hold"],
    [{ hostBanned: true }, "on-hold"],
  ])("with %j takes no more spots, but lets some go", (stopped, reason) => {
    const held = { ...base, event: { ...event, ...stopped }, held: 3 };
    expect(decideHandBooking({ ...held, spots: 4 })).toMatchObject({ reason });
    expect(decideHandBooking({ ...held, spots: 2 })).toEqual({ ok: true });
  });
});

describe("decideHandCancel", () => {
  const booking = { status: "confirmed" as const, holdExpiresAt: null, checkedInAt: null };

  it("works until the event ends, for a guest who hasn't arrived", () => {
    expect(decideHandCancel({ booking, event, now: NOW })).toEqual({ ok: true });
    expect(decideHandCancel({ booking, event, now: ENDED })).toEqual({ ok: false, reason: "ended" });
    expect(decideHandCancel({ booking: { ...booking, checkedInAt: NOW }, event, now: NOW })).toEqual({ ok: false, reason: "checked-in" });
  });

  it("needs a live booking", () => {
    expect(decideHandCancel({ booking: null, event, now: NOW })).toEqual({ ok: false, reason: "no-booking" });
    expect(decideHandCancel({ booking: { ...booking, status: "cancelled" }, event, now: NOW })).toEqual({ ok: false, reason: "no-booking" });
  });
});
