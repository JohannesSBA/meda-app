// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { ReportBooking } from "@/lib/partner-reports/rules";

const requireWorkspace = vi.fn();
const checkLimit = vi.fn();
const load = { loadReport: vi.fn(), loadReportBookings: vi.fn(), loadReportGuests: vi.fn(), loadReportPayments: vi.fn() };
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/limits/service", () => ({ checkLimit }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace, loadSpaces: async () => [] }));
vi.mock("@/lib/partner-reports/service", () => load);
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));

const { GET } = await import("@/app/(partner)/partner/reports/export/route");
const get = (query: string) => GET(new NextRequest(`http://localhost/partner/reports/export?from=2026-12-01&to=2026-12-24&${query}`));
const lines = async (query: string) => (await (await get(query)).text()).trim().split("\r\n");

const booking: ReportBooking = { id: "b", eventId: "e", guestId: "g", guestName: "=Kebede", phone: "+251911234567", title: "Pitch booking", isRental: true, startsAt: new Date("2026-12-10T15:00:00Z"), durationMinutes: 90, spaceId: "n", spaceName: "Near", spots: 1, isOn: true, priceSantim: 225_000, paidSantim: 50_000, owedSantim: 175_000 };

beforeEach(() => {
  vi.resetAllMocks();
  requireWorkspace.mockResolvedValue({ organizationId: "o1", user: { id: "owner" }, role: "owner", pausedAt: new Date() });
  checkLimit.mockResolvedValue({ ok: true });
  load.loadReportBookings.mockResolvedValue([booking, { ...booking, guestName: "Sara", phone: null, isOn: false, owedSantim: 0 }]);
});

it("downloads the bookings of those days, for a paused partner too", async () => {
  const response = await get("what=bookings");
  expect(load.loadReportBookings).toHaveBeenCalledWith({ organizationId: "o1", filter: { preset: null, from: "2026-12-01", to: "2026-12-24", spaceId: null }, now: expect.any(Date) });
  expect(response.headers.get("content-disposition")).toBe('attachment; filename="bookings-2026-12-01-2026-12-24.csv"');
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await lines("what=bookings")).toEqual([
    "Date,Start,Minutes,What,Pitch,Guest,Phone,Spots,Status,Price (ETB),Paid (ETB),Still to pay (ETB)",
    "2026-12-10,18:00,90,Pitch booking,Near,'=Kebede,0911 234 567,1,Confirmed,2250,500,1750",
    "2026-12-10,18:00,90,Pitch booking,Near,Sara,,1,Cancelled,2250,500,0",
  ]);
  expect(await lines("what=unpaid")).toHaveLength(2);
});

it("downloads guests, payments and the summary", async () => {
  load.loadReportGuests.mockResolvedValue([{ guestId: "g", guestName: "Kebede", phone: null, bookings: 2, cancelled: 1, bookedSantim: 100, paidSantim: 0, owedSantim: 100, isNew: true }]);
  expect(await lines("what=guests")).toEqual(["Guest,Phone,New guest,Bookings,Cancelled bookings,Booked (ETB),Paid (ETB),Still to pay (ETB)", "Kebede,,Yes,2,1,1,0,1"]);
  load.loadReportPayments.mockResolvedValue([{ paidAt: new Date("2026-12-09T22:00:00Z"), guestName: null, title: "Game", isRental: false, spaceName: null, playedAt: booking.startsAt, method: "online", amountSantim: 10_000, feeSantim: 500 }]);
  expect((await lines("what=payments"))[1]).toBe("2026-12-10,,Game,,2026-12-10,Online on Meda,100,5");
  load.loadReport.mockResolvedValue({
    figures: { bookedSantim: 100_000, owedSantim: 0, total: 4, confirmed: 3, cancelled: 1, cancelledShare: 0.25, averageSantim: null, newGuests: 1, returningGuests: 2, returningShare: 2 / 3 },
    money: { bookingsSantim: 0, incomeSantim: 0, expensesSantim: 50_000, leftSantim: -50_000 },
    byPitch: [{ spaceId: null, name: null, santim: 100_000, bookings: 3 }],
    use: null,
  });
  expect(await lines("what=summary")).toEqual(expect.arrayContaining(["Days,2026-12-01 – 2026-12-24", "Pitch,All pitches", "Booked (ETB),1000", "Left over (ETB),-500", "By pitch: Not on a pitch (ETB),1000", "Returning guests (%),66.7", "How full your pitches are: Evenings and weekends (%),"]));
});

it("is only for those who see the reports, and not found for a table there isn't", async () => {
  await expect(get("what=secrets")).rejects.toThrow("not found");
  requireWorkspace.mockRejectedValue(new Error("not found"));
  await expect(get("what=guests")).rejects.toThrow("not found");
  expect(requireWorkspace).toHaveBeenCalledWith("seeReports");
  expect(load.loadReportGuests).not.toHaveBeenCalled();
});

it("reads nothing after too many downloads in an hour", async () => {
  checkLimit.mockResolvedValue({ ok: false, waitMinutes: 12 });
  expect((await get("what=bookings")).status).toBe(429);
  expect(checkLimit).toHaveBeenCalledWith("exportReport", { account: "owner" });
  expect(load.loadReportBookings).not.toHaveBeenCalled();
});
