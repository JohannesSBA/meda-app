import { describe, expect, it } from "vitest";
import { decideEventCancel, decideEventEdit, eventFormValues } from "@/lib/events/manage-rules";
import type { NewEventInput } from "@/lib/events/new-event";

const now = new Date("2026-12-18T10:00:00Z");
const current = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15050,
  payment: "online" as const,
  capacity: 10,
  cancelledAt: null,
  spaceId: null,
};
const same: NewEventInput = { ...current, kind: "5-a-side" };

describe("eventFormValues", () => {
  it("fills the form in Addis Ababa time and ETB", () => {
    expect(eventFormValues(current)).toMatchObject({ date: "2026-12-19", time: "16:00", priceEtb: "150.50", capacity: "10", durationMinutes: "90" });
    expect(eventFormValues({ ...current, priceSantim: 15000 }).priceEtb).toBe("150");
  });
});

describe("decideEventEdit", () => {
  it("allows a rename without telling anyone", () => {
    expect(decideEventEdit({ current, input: { ...same, title: "New name" }, heldSpots: 4, hasBookings: true, hasPayments: false, now })).toEqual({ ok: true, notifyGuests: false });
  });
  it("tells guests when the time or the place changes, if anyone booked", () => {
    const later = { ...same, startsAt: new Date("2026-12-19T14:00:00Z") };
    expect(decideEventEdit({ current, input: later, heldSpots: 1, hasBookings: true, hasPayments: false, now })).toEqual({ ok: true, notifyGuests: true });
    expect(decideEventEdit({ current, input: { ...same, venue: "Other pitch" }, heldSpots: 1, hasBookings: true, hasPayments: false, now })).toEqual({ ok: true, notifyGuests: true });
    expect(decideEventEdit({ current, input: later, heldSpots: 0, hasBookings: false, hasPayments: false, now })).toEqual({ ok: true, notifyGuests: false });
  });
  it("keeps capacity at or above the spots held, and the price once people booked", () => {
    const result = decideEventEdit({ current, input: { ...same, capacity: 3, priceSantim: 100 }, heldSpots: 4, hasBookings: true, hasPayments: false, now });
    expect(result).toMatchObject({ ok: false, errors: { capacity: expect.stringContaining("4"), priceEtb: expect.any(String) } });
    expect(decideEventEdit({ current, input: { ...same, priceSantim: 100 }, heldSpots: 0, hasBookings: false, hasPayments: false, now })).toMatchObject({ ok: true });
  });
  it("keeps how guests pay once people booked (MED-35)", () => {
    const direct = { ...same, payment: "direct" as const };
    expect(decideEventEdit({ current, input: direct, heldSpots: 1, hasBookings: true, hasPayments: false, now })).toEqual({ ok: false, errors: { payment: expect.stringContaining("already booked") } });
    expect(decideEventEdit({ current, input: direct, heldSpots: 0, hasBookings: false, hasPayments: false, now })).toMatchObject({ ok: true });
    // A checkout whose hold ran out can still be confirmed by Chapa.
    expect(decideEventEdit({ current, input: direct, heldSpots: 0, hasBookings: false, hasPayments: true, now })).toMatchObject({ ok: false, errors: { payment: expect.any(String) } });
    expect(decideEventEdit({ current, input: { ...same, priceSantim: 100 }, heldSpots: 0, hasBookings: false, hasPayments: true, now })).toMatchObject({ ok: true });
    expect(decideEventEdit({ current: { ...current, payment: "direct" }, input: { ...same, payment: undefined }, heldSpots: 1, hasBookings: true, hasPayments: false, now })).toMatchObject({ ok: true });
  });
  it("lets a host keep a start that is minutes away, but not move it there", () => {
    const fiveMinutesBefore = new Date(current.startsAt.getTime() - 5 * 60_000);
    expect(decideEventEdit({ current, input: { ...same, venue: "Other pitch" }, heldSpots: 0, hasBookings: false, hasPayments: false, now: fiveMinutesBefore })).toMatchObject({ ok: true });
    const tooSoon = { ...same, startsAt: new Date(now.getTime() + 10 * 60_000) };
    expect(decideEventEdit({ current, input: tooSoon, heldSpots: 0, hasBookings: false, hasPayments: false, now })).toMatchObject({ ok: false, errors: { date: expect.stringMatching(/15 minutes/) } });
  });
  it("refuses once the event started or was cancelled", () => {
    expect(decideEventEdit({ current, input: same, heldSpots: 0, hasBookings: false, hasPayments: false, now: current.startsAt })).toEqual({ ok: false, reason: "started" });
    expect(decideEventEdit({ current: { ...current, cancelledAt: now }, input: same, heldSpots: 0, hasBookings: false, hasPayments: false, now })).toEqual({ ok: false, reason: "cancelled" });
  });
});

describe("decideEventCancel", () => {
  it("cancels once, before the start", () => {
    expect(decideEventCancel(current, now)).toEqual({ ok: true });
    expect(decideEventCancel({ ...current, cancelledAt: now }, now)).toEqual({ ok: false, reason: "cancelled" });
    expect(decideEventCancel(current, current.startsAt)).toEqual({ ok: false, reason: "started" });
  });
});
