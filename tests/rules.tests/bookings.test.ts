import { describe, expect, it } from "vitest";
import { decideBooking, decideCancel, isLiveBooking, PENDING_HOLD_MINUTES } from "@/lib/bookings/rules";

const NOW = new Date("2026-12-18T09:00:00Z");
const event = {
  organizerId: "host",
  organizationId: null,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  priceSantim: 15000,
  payment: "online" as const,
  capacity: 10,
  cancelledAt: null,
  membersOnly: false,
  visibility: "public" as const,
};
const base = { event, taken: 0, existing: null, userId: "player", spots: 2, now: NOW };

describe("isLiveBooking", () => {
  it("counts confirmed bookings and pending ones inside their hold", () => {
    expect(isLiveBooking({ status: "confirmed", holdExpiresAt: null }, NOW)).toBe(true);
    expect(isLiveBooking({ status: "pending", holdExpiresAt: new Date("2026-12-18T09:00:01Z") }, NOW)).toBe(true);
    expect(isLiveBooking({ status: "pending", holdExpiresAt: null }, NOW)).toBe(true);
  });

  it("doesn't count expired holds or cancelled bookings", () => {
    expect(isLiveBooking({ status: "pending", holdExpiresAt: NOW }, NOW)).toBe(false);
    expect(isLiveBooking({ status: "cancelled", holdExpiresAt: null }, NOW)).toBe(false);
  });
});

describe("decideBooking", () => {
  it("holds spots on a paid event while the person pays", () => {
    expect(decideBooking(base)).toEqual({
      ok: true,
      status: "pending",
      holdExpiresAt: new Date(NOW.getTime() + PENDING_HOLD_MINUTES * 60_000),
    });
  });

  it("confirms a free event at once", () => {
    expect(decideBooking({ ...base, event: { ...event, priceSantim: 0 } })).toEqual({ ok: true, status: "confirmed", holdExpiresAt: null });
  });

  it("takes the last spots exactly, and refuses one more", () => {
    expect(decideBooking({ ...base, taken: 8 }).ok).toBe(true);
    expect(decideBooking({ ...base, taken: 9 })).toEqual({ ok: false, reason: "not-enough-spots", spotsLeft: 1 });
  });

  it("refuses cancelled events", () => {
    expect(decideBooking({ ...base, event: { ...event, cancelledAt: NOW } })).toEqual({ ok: false, reason: "cancelled" });
  });

  it("takes no bookings for a private event, and tells only its own people and its guests that it exists (MED-19)", () => {
    const hidden = { ...event, organizationId: "bole", visibility: "private" as const };
    expect(decideBooking({ ...base, event: hidden })).toEqual({ ok: false, reason: "not-found" });
    // Not even that it was cancelled.
    expect(decideBooking({ ...base, event: { ...hidden, cancelledAt: NOW } })).toEqual({ ok: false, reason: "not-found" });
    expect(decideBooking({ ...base, event: hidden, existing: { status: "cancelled", holdExpiresAt: null } })).toEqual({ ok: false, reason: "not-found" });
    expect(decideBooking({ ...base, event: hidden, existing: { status: "confirmed", holdExpiresAt: null } })).toEqual({ ok: false, reason: "already-booked" });
    expect(decideBooking({ ...base, event: hidden, organizationId: "bole" })).toEqual({ ok: false, reason: "host" });
    expect(decideBooking({ ...base, event: { ...hidden, visibility: "link" } }).ok).toBe(true);
  });

  it("lets only group members book a members-only game", () => {
    const game = { ...event, membersOnly: true };
    expect(decideBooking({ ...base, event: game })).toEqual({ ok: false, reason: "members-only" });
    expect(decideBooking({ ...base, event: game, isGroupMember: true }).ok).toBe(true);
  });

  it("refuses new spots while reports have paused sales (issue #85)", () => {
    expect(decideBooking({ ...base, event: { ...event, salesPausedAt: new Date("2026-12-01T00:00:00Z") } })).toEqual({ ok: false, reason: "sales-paused" });
    expect(decideBooking({ ...base, event: { ...event, salesPausedAt: null } }).ok).toBe(true);
  });

  it("refuses new spots while a red flag holds the event for review (issue #86)", () => {
    expect(decideBooking({ ...base, event: { ...event, reviewHeldAt: new Date("2026-12-01T00:00:00Z") } })).toEqual({ ok: false, reason: "in-review" });
    expect(decideBooking({ ...base, event: { ...event, reviewHeldAt: null } }).ok).toBe(true);
  });

  it("refuses unknown, started and own events, double bookings and bad spot counts", () => {
    expect(decideBooking({ ...base, event: null })).toEqual({ ok: false, reason: "not-found" });
    expect(decideBooking({ ...base, now: event.startsAt })).toEqual({ ok: false, reason: "started" });
    expect(decideBooking({ ...base, userId: "host" })).toEqual({ ok: false, reason: "host" });
    expect(decideBooking({ ...base, existing: { status: "confirmed", holdExpiresAt: null } })).toEqual({ ok: false, reason: "already-booked" });
    for (const spots of [0, 7, 1.5, Number.NaN]) expect(decideBooking({ ...base, spots })).toEqual({ ok: false, reason: "invalid-spots" });
  });

  it("lets someone book again after cancelling or letting a hold expire", () => {
    expect(decideBooking({ ...base, existing: { status: "cancelled", holdExpiresAt: null } }).ok).toBe(true);
    expect(decideBooking({ ...base, existing: { status: "pending", holdExpiresAt: NOW } }).ok).toBe(true);
  });
});

describe("decideCancel", () => {
  it("cancels a live booking before the start", () => {
    expect(decideCancel({ booking: { status: "pending", holdExpiresAt: null }, event, now: NOW })).toEqual({ ok: true });
  });

  it("refuses without a live booking or once the event started", () => {
    expect(decideCancel({ booking: null, event, now: NOW })).toEqual({ ok: false, reason: "no-booking" });
    expect(decideCancel({ booking: { status: "cancelled", holdExpiresAt: null }, event, now: NOW })).toEqual({ ok: false, reason: "no-booking" });
    expect(decideCancel({ booking: { status: "confirmed", holdExpiresAt: null }, event, now: event.startsAt })).toEqual({ ok: false, reason: "started" });
  });
});
