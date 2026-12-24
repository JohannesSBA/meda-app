import { describe, expect, it } from "vitest";
import { bookingFigures, busyHours, pitchUse, reportGuests, revenueByPitch, revenueOverTime, roundUp, type ReportBooking } from "@/lib/partner-reports/rules";
import { addisAbabaToUtc } from "@/lib/time";

const at = (day: string, time: string) => addisAbabaToUtc(day, time) as Date;
const START = at("2026-12-01", "00:00");
let id = 0;
const booking = (over: Partial<ReportBooking> = {}): ReportBooking => ({
  id: String(id++),
  eventId: "e",
  guestId: "kebede",
  guestName: "Kebede",
  phone: null,
  title: "Game",
  isRental: false,
  startsAt: at("2026-12-10", "18:00"),
  durationMinutes: 60,
  spaceId: "near",
  spaceName: "Near",
  spots: 1,
  isOn: true,
  priceSantim: 100_000,
  paidSantim: 0,
  owedSantim: 100_000,
  ...over,
});
const cancelled = { isOn: false, owedSantim: 0 };

describe("the figures", () => {
  it("add up what goes ahead, and count cancelled bookings only as cancelled", () => {
    const bookings = [booking(), booking({ priceSantim: 50_000, owedSantim: 0, guestId: "sara" }), booking({ priceSantim: 0, owedSantim: 0, guestId: null }), booking({ ...cancelled, guestId: "gone" })];
    expect(bookingFigures(bookings, new Map([["kebede", at("2026-11-30", "23:00")], ["sara", START]]), START)).toEqual({
      bookedSantim: 150_000,
      owedSantim: 100_000,
      total: 4,
      confirmed: 3,
      cancelled: 1,
      cancelledShare: 0.25,
      averageSantim: 75_000,
      newGuests: 1,
      returningGuests: 1,
      returningShare: 0.5,
    });
  });

  it("have no averages or shares when there was nothing", () => {
    expect(bookingFigures([], new Map(), START)).toMatchObject({ total: 0, cancelledShare: null, averageSantim: null, returningShare: null });
  });

  it("list pitches by what they brought in", () => {
    expect(revenueByPitch([booking({ spaceId: null, spaceName: null }), booking({ priceSantim: 300_000 }), booking({ ...cancelled, spaceId: "far" })])).toEqual([
      { spaceId: "near", name: "Near", santim: 300_000, bookings: 1 },
      { spaceId: null, name: null, santim: 100_000, bookings: 1 },
    ]);
  });

  it("list guests, new ones marked", () => {
    const rows = [booking({ paidSantim: 40_000, owedSantim: 60_000 }), booking({ ...cancelled, paidSantim: 5_000 }), booking({ guestId: "sara", priceSantim: 900_000 }), booking({ guestId: null })];
    expect(reportGuests(rows, new Map([["kebede", at("2026-10-01", "10:00")], ["sara", at("2026-12-10", "18:00")]]), START)).toEqual([
      expect.objectContaining({ guestId: "sara", isNew: true, bookings: 1 }),
      expect.objectContaining({ guestId: "kebede", isNew: false, bookings: 1, cancelled: 1, bookedSantim: 100_000, paidSantim: 45_000, owedSantim: 60_000 }),
    ]);
  });
});

describe("what was booked over time", () => {
  it("goes by day in Addis Ababa for a month, with the empty days in it", () => {
    const { size, buckets } = revenueOverTime([booking({ startsAt: new Date("2026-12-09T21:30:00Z") }), booking(cancelled)], { from: "2026-12-01", to: "2026-12-31" });
    expect([size, buckets.length]).toEqual(["day", 31]);
    expect(buckets.filter(({ santim }) => santim > 0)).toEqual([{ from: "2026-12-10", to: "2026-12-10", santim: 100_000 }]);
  });

  it("goes by week, then by month, cut to the days asked for", () => {
    const weeks = revenueOverTime([booking()], { from: "2026-12-02", to: "2027-01-05" });
    expect(weeks).toMatchObject({ size: "week", buckets: [{ from: "2026-12-02", to: "2026-12-06", santim: 0 }, { from: "2026-12-07", to: "2026-12-13", santim: 100_000 }, {}, {}, {}, { to: "2027-01-05" }] });
    const months = revenueOverTime([booking()], { from: "2026-01-15", to: "2026-12-31" });
    expect([months.size, months.buckets.length, months.buckets[0].from]).toEqual(["month", 12, "2026-01-15"]);
  });

  it("ends its axis on a round number", () => {
    expect([0, 1, 3, 1_500, 5_000, 7_200].map(roundUp)).toEqual([1, 1, 5, 2_000, 5_000, 10_000]);
  });
});

describe("how full the pitches are", () => {
  // Thursday, December 10 and Saturday, December 12, 2026: open from 4 PM to 8 PM.
  const hours = new Map([["near", [4, 6].map((weekday) => ({ weekday, opensMinute: 960, closesMinute: 1200 }))]]);
  const near = { id: "near", createdAt: START, retiredAt: null };
  const base = { from: "2026-12-10", to: "2026-12-12", spaces: [near], hours, closures: [], events: [] };
  const event = (day: string, time: string, durationMinutes: number, spaceId: string | null = "near") => ({ spaceId, startsAt: at(day, time), durationMinutes });

  it("splits evenings and weekends from the rest, and leaves out time before opening", () => {
    const events = [event("2026-12-10", "15:00", 150), event("2026-12-12", "16:00", 60), event("2026-12-10", "18:00", 60, "far"), event("2026-12-10", "18:00", 60, null)];
    expect(pitchUse({ ...base, events })).toEqual({
      quiet: { bookedMinutes: 60, openMinutes: 60 },
      peak: { bookedMinutes: 90, openMinutes: 180 + 240 },
      all: { bookedMinutes: 150, openMinutes: 480 },
    });
  });

  it("doesn't count closures, or days before a pitch was added or after it was retired", () => {
    const closures = [{ spaceId: "near", startsAt: at("2026-12-10", "18:00"), endsAt: at("2026-12-12", "17:00") }];
    expect(pitchUse({ ...base, closures })?.all.openMinutes).toBe(120 + 180);
    expect(pitchUse({ ...base, spaces: [{ ...near, createdAt: at("2026-12-11", "09:00") }] })?.all.openMinutes).toBe(240);
    expect(pitchUse({ ...base, spaces: [{ ...near, retiredAt: at("2026-12-10", "09:00") }] })?.all.openMinutes).toBe(240);
  });

  it("can't say without opening hours", () => {
    expect(pitchUse({ ...base, hours: new Map() })).toBeNull();
  });
});

describe("busy hours", () => {
  const days = { from: "2026-12-07", to: "2026-12-13" };
  it("put a game under every hour and day it touches", () => {
    const busy = busyHours([{ spaceId: null, startsAt: at("2026-12-10", "18:30"), durationMinutes: 60 }, { spaceId: null, startsAt: at("2026-12-11", "19:00"), durationMinutes: 60 }], days);
    expect(busy).toMatchObject({ hours: [18, 19], busiestWeekday: 4, busiestHour: 19 });
    expect(busy?.minutes[3]).toEqual([30, 30]);
    expect(busy?.minutes[4]).toEqual([0, 60]);
  });

  it("leave out the part of a late game outside the days", () => {
    const late = { spaceId: null, startsAt: at("2026-12-06", "23:00"), durationMinutes: 120 };
    expect(busyHours([late], days)).toMatchObject({ hours: [0], busiestWeekday: 1 });
    expect(busyHours([], days)).toBeNull();
  });
});
