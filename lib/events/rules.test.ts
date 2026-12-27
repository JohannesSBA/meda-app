import { describe, expect, it } from "vitest";
import {
  bookingTotalSantim,
  canOpenEvent,
  clampSpots,
  eventEndsAt,
  eventViewerRole,
  groupEventsByDay,
  hasFinished,
  hasStarted,
  isOwnEvent,
  isSoldOut,
  MAX_SPOTS_PER_BOOKING,
  myEventRole,
  runsEvent,
  type EventActor,
  sortByStart,
  spotsLeft,
  type EventListing,
} from "@/lib/events/rules";
import type { OrganizationRole } from "@/lib/organizations/rules";

function makeEvent(overrides: Partial<EventListing>): EventListing {
  return {
    id: "e",
    title: "Game",
    kind: "Pickup game",
    venue: "Pitch",
    area: "Bole",
    startsAt: "2026-12-19T13:00:00Z",
    durationMinutes: 60,
    priceSantim: 10000,
    capacity: 10,
    spotsLeft: 5,
    ...overrides,
  };
}

describe("sortByStart", () => {
  it("orders by start time without changing the input", () => {
    const input = [
      makeEvent({ id: "late", startsAt: "2026-12-20T10:00:00Z" }),
      makeEvent({ id: "early", startsAt: "2026-12-19T10:00:00Z" }),
    ];
    expect(sortByStart(input).map((e) => e.id)).toEqual(["early", "late"]);
    expect(input[0]?.id).toBe("late");
  });
});

describe("groupEventsByDay", () => {
  it("groups by Addis Ababa day, in order", () => {
    const days = groupEventsByDay([
      makeEvent({ id: "sun", startsAt: "2026-12-20T09:00:00Z" }),
      makeEvent({ id: "sat-pm", startsAt: "2026-12-19T13:00:00Z" }),
      makeEvent({ id: "sat-am", startsAt: "2026-12-19T05:00:00Z" }),
    ]);
    expect(days.map((d) => d.weekday)).toEqual(["Saturday", "Sunday"]);
    expect(days[0]?.events.map((e) => e.id)).toEqual(["sat-am", "sat-pm"]);
  });

  it("puts an event at 1 AM EAT on its Addis day, not its UTC day", () => {
    const days = groupEventsByDay([makeEvent({ startsAt: "2026-12-18T22:00:00Z" })]);
    expect(days[0]?.key).toBe("2026-12-19");
  });

  it("returns nothing for no events", () => {
    expect(groupEventsByDay([])).toEqual([]);
  });
});

describe("isSoldOut", () => {
  it("is true only when no spots are left", () => {
    expect(isSoldOut({ spotsLeft: 0 })).toBe(true);
    expect(isSoldOut({ spotsLeft: 1 })).toBe(false);
  });
});

describe("clampSpots", () => {
  it("keeps at least one spot", () => {
    expect(clampSpots(0, 5)).toBe(1);
    expect(clampSpots(-3, 5)).toBe(1);
  });

  it("never goes above the spots left", () => {
    expect(clampSpots(4, 3)).toBe(3);
  });

  it("never goes above the per-booking limit", () => {
    expect(clampSpots(100, 100)).toBe(MAX_SPOTS_PER_BOOKING);
    expect(clampSpots(Number.POSITIVE_INFINITY, 100)).toBe(MAX_SPOTS_PER_BOOKING);
  });

  it("returns zero when the event is full", () => {
    expect(clampSpots(1, 0)).toBe(0);
  });

  it("drops fractions", () => {
    expect(clampSpots(2.7, 5)).toBe(2);
  });
});

describe("bookingTotalSantim", () => {
  it("multiplies price by spots", () => {
    expect(bookingTotalSantim(15000, 3)).toBe(45000);
    expect(bookingTotalSantim(0, 3)).toBe(0);
  });
});

describe("clampSpots with bad input", () => {
  it("treats NaN as one spot", () => {
    expect(clampSpots(Number.NaN, 5)).toBe(1);
  });
});

describe("eventEndsAt and hasFinished", () => {
  const game = { startsAt: new Date("2026-12-19T13:00:00Z"), durationMinutes: 90 };

  it("ends at the start plus the duration", () => {
    expect(eventEndsAt(game).toISOString()).toBe("2026-12-19T14:30:00.000Z");
  });

  it("is finished from the end time on, not before", () => {
    expect(hasFinished(game, new Date("2026-12-19T14:29:59Z"))).toBe(false);
    expect(hasFinished(game, new Date("2026-12-19T14:30:00Z"))).toBe(true);
  });
});

describe("myEventRole", () => {
  const event = { id: "e1", organizerId: "host" };

  it("says hosting for the host, even with a booking", () => {
    expect(myEventRole({ event, bookingId: "b1", spots: 2, status: "confirmed" }, "host")).toEqual({ kind: "hosting" });
  });

  it("says booked with the spots and status otherwise", () => {
    expect(myEventRole({ event, bookingId: "b1", spots: 2, status: "pending" }, "player")).toEqual({ kind: "booked", bookingId: "b1", spots: 2, status: "pending" });
  });

  it("throws for a row with neither role", () => {
    expect(() => myEventRole({ event, bookingId: null, spots: null, status: null }, "player")).toThrow(/without a hosting role/);
    expect(() => myEventRole({ event, bookingId: "b1", spots: 1, status: "cancelled" }, "player")).toThrow(/without a hosting role/);
  });
});

describe("spotsLeft", () => {
  it("is capacity minus taken, never below zero", () => {
    expect(spotsLeft(10, 3)).toBe(7);
    expect(spotsLeft(10, 10)).toBe(0);
    expect(spotsLeft(10, 12)).toBe(0);
  });

  it("refuses impossible numbers", () => {
    expect(() => spotsLeft(0, 0)).toThrow(RangeError);
    expect(() => spotsLeft(10, -1)).toThrow(RangeError);
  });
});

describe("eventViewerRole", () => {
  it("tells the host, a signed-in guest and a visitor apart", () => {
    expect(eventViewerRole({ organizerId: "host" }, "host")).toBe("host");
    expect(eventViewerRole({ organizerId: "host" }, "player")).toBe("guest");
    expect(eventViewerRole({ organizerId: "host" }, null)).toBe("visitor");
  });
});

describe("hasStarted", () => {
  it("is true from the start time on", () => {
    const event = { startsAt: new Date("2026-12-19T13:00:00Z") };
    expect(hasStarted(event, new Date("2026-12-19T12:59:59Z"))).toBe(false);
    expect(hasStarted(event, new Date("2026-12-19T13:00:00Z"))).toBe(true);
  });
});

describe("runsEvent", () => {
  it("goes by the partner for a partner's event, and by the host for any other", () => {
    const partners = { organizerId: "owner", organizationId: "bole" };
    const manager = { role: "manager", seesReports: false } as const;
    const nobody = { organizationId: null, access: null };
    const runs = (event: Parameters<typeof runsEvent>[0], actor: EventActor) => runsEvent(event, actor, "runEvents");
    expect(runs(partners, { userId: "staff", organizationId: "bole", access: manager })).toBe(true);
    expect(runs(partners, { userId: "staff", organizationId: "other", access: manager })).toBe(false);
    // Its organizer, once they left the partner.
    expect(runs(partners, { userId: "owner", ...nobody })).toBe(false);
    expect(runs({ organizerId: "host", organizationId: null }, { userId: "host", ...nobody })).toBe(true);
    expect(runs({ organizerId: "host", organizationId: null }, { userId: "guest", ...nobody })).toBe(false);
    // An event whose host deleted their account belongs to nobody.
    expect(runs({ organizerId: null, organizationId: null }, { userId: "guest", ...nobody })).toBe(false);
  });

  it("goes by the role in the partner, though the event stays everyone's own (MED-64)", () => {
    const event = { organizerId: "owner", organizationId: "bole" };
    const as = (role: OrganizationRole) => ({ userId: "staff", organizationId: "bole", access: { role, seesReports: false } });
    expect(runsEvent(event, as("receptionist"), "takeBookings")).toBe(true);
    expect(runsEvent(event, as("receptionist"), "runEvents")).toBe(false);
    expect(runsEvent(event, as("accountant"), "takeBookings")).toBe(false);
    expect(isOwnEvent(event, as("accountant"))).toBe(true);
  });
});

describe("canOpenEvent", () => {
  const outsider = { runsIt: false, isAdmin: false, booking: null };
  const hidden = { visibility: "private" as const, cancelledAt: null };

  it("opens public and link-only events for anyone", () => {
    expect(canOpenEvent({ visibility: "public", cancelledAt: null }, outsider)).toBe(true);
    expect(canOpenEvent({ visibility: "link", cancelledAt: null }, outsider)).toBe(true);
  });

  it("opens a private one only for those who run it, admins and guests holding spots", () => {
    expect(canOpenEvent(hidden, outsider)).toBe(false);
    expect(canOpenEvent(hidden, { ...outsider, runsIt: true })).toBe(true);
    expect(canOpenEvent(hidden, { ...outsider, isAdmin: true })).toBe(true);
    expect(canOpenEvent(hidden, { ...outsider, booking: "live" })).toBe(true);
    expect(canOpenEvent(hidden, { ...outsider, booking: "ended" })).toBe(false);
  });

  it("keeps the page for guests whose bookings ended with the event", () => {
    const cancelled = { ...hidden, cancelledAt: new Date("2026-12-22T09:00:00Z") };
    expect(canOpenEvent(cancelled, { ...outsider, booking: "ended" })).toBe(true);
    expect(canOpenEvent(cancelled, outsider)).toBe(false);
  });
});
