import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const load = { requireWorkspace: vi.fn(), loadSpaces: vi.fn(), loadReport: vi.fn() };
const loadFirstThing = vi.fn(async (): Promise<object | null> => null);
vi.mock("@/lib/organizations/first-thing-service", () => ({ loadFirstThing }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace: load.requireWorkspace, loadSpaces: load.loadSpaces }));
vi.mock("@/lib/partner-reports/service", () => ({ loadReport: load.loadReport }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));

const { Report } = await import("@/app/(partner)/partner/reports/_components/report");
const PITCH = "11111111-1111-4111-8111-111111111111";
const open = async (values: Record<string, string> = {}) => render(await Report({ searchParams: Promise.resolve(values) }));
const region = (name: string) => within(screen.getByRole("region", { name }));

const owing = { id: "b1", eventId: "e1", guestName: "Kebede", title: "Pitch booking", isRental: true, startsAt: new Date("2026-12-10T15:00:00Z"), owedSantim: 175_000 };
const report = {
  figures: { bookedSantim: 500_000, owedSantim: 175_000, total: 4, confirmed: 3, cancelled: 1, cancelledShare: 0.25, averageSantim: 166_700, newGuests: 1, returningGuests: 2, returningShare: 2 / 3 },
  money: { bookingsSantim: 325_000, incomeSantim: 0, expensesSantim: 400_000, leftSantim: -75_000 },
  overTime: { size: "week", buckets: [{ from: "2026-12-01", to: "2026-12-06", santim: 0 }, { from: "2026-12-07", to: "2026-12-13", santim: 500_000 }] },
  byPitch: [{ spaceId: PITCH, name: "Near pitch", santim: 450_000, bookings: 2 }, { spaceId: null, name: null, santim: 50_000, bookings: 1 }],
  use: { all: { bookedMinutes: 150, openMinutes: 600 }, peak: { bookedMinutes: 150, openMinutes: 300 }, quiet: { bookedMinutes: 0, openMinutes: 0 } },
  busy: { hours: [18, 19], minutes: [[0, 0], [0, 0], [0, 0], [60, 90], [0, 0], [0, 0], [0, 0]], busiestWeekday: 4, busiestHour: 19 },
  unpaid: Array.from({ length: 10 }, (_, index) => ({ ...owing, id: `b${index}` })),
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z"), toFake: ["Date"] });
  load.requireWorkspace.mockResolvedValue({ organizationId: "o1", role: "owner" });
  load.loadSpaces.mockResolvedValue([{ id: PITCH, name: "Near pitch", retiredAt: null }]);
  load.loadReport.mockResolvedValue(report);
});

it("shows the owner this month: money, bookings, pitches, hours and who still owes", async () => {
  await open();
  expect(load.loadReport).toHaveBeenCalledWith({ organizationId: "o1", filter: { preset: "month", from: "2026-12-01", to: "2026-12-31", spaceId: null }, now: expect.any(Date) });
  expect(region("Money").getByText("Left over").nextSibling).toHaveTextContent("−750 ETB");
  expect(region("Money").getByText("Other income").nextSibling).toHaveTextContent("0 ETB");
  expect(region("Bookings and guests").getByText("25% of all")).toBeInTheDocument();
  expect(region("Booked each week (ETB)").getByRole("row", { name: /Dec 7.*5,000 ETB/, hidden: true })).toBeInTheDocument();
  expect(region("By pitch").getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Near pitch4,500 ETB · 2 bookings", "Not on a pitch500 ETB · 1 booking"]);
  expect(region("How full your pitches are").getAllByRole("listitem").map((row) => row.textContent)).toEqual(["All opening hours25% · 2.5 of 10 hours", "Evenings and weekends50% · 2.5 of 5 hours", "Weekdays before 5 PMNot open then"]);
  expect(region("Busiest hours").getByText(/^Thursday is the busiest day, and most is played from 7\sPM\.$/)).toBeInTheDocument();
  expect(region("Busiest hours").getByRole("row", { name: /^7\sPM 1\.5$/ })).toBeInTheDocument();
  expect(region("Still to pay").getAllByRole("link")).toHaveLength(8);
  expect(region("Still to pay").getByText("2 more are in the download.")).toBeInTheDocument();
  expect(region("Download").getByRole("link", { name: "Guests" })).toHaveAttribute("href", "/partner/reports/export?what=guests");
});

it("keeps the days and the pitch in every link, and says what one pitch leaves out", async () => {
  await open({ from: "2026-12-01", to: "2026-12-10", pitch: PITCH });
  expect(screen.getByText("Only Near pitch")).toBeInTheDocument();
  expect(region("Money").getByText(/aren't in one pitch's report/)).toBeInTheDocument();
  expect(region("Download").getByRole("link", { name: "Bookings" })).toHaveAttribute("href", `/partner/reports/export?from=2026-12-01&to=2026-12-10&pitch=${PITCH}&what=bookings`);
  expect(screen.getByRole("link", { name: "Last month" })).toHaveAttribute("href", `/partner/reports?range=last_month&pitch=${PITCH}`);
  expect(screen.getByLabelText("From")).toHaveValue("2026-12-01");
});

it("says so when there is nothing yet, and how to see how full the pitches are", async () => {
  load.loadReport.mockResolvedValue({ ...report, overTime: { size: "day", buckets: [{ from: "2026-12-24", to: "2026-12-24", santim: 0 }] }, byPitch: [], use: null, busy: null, unpaid: [] });
  await open();
  for (const text of ["Nothing with a price was booked on these days.", "No bookings on these days.", "Nothing was played on these days.", "Everyone has paid."]) expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Set opening hours" })).toHaveAttribute("href", "/partner/settings/pitches");
});

it("says what will show here instead of a page of zeros, before there are any numbers (MED-83)", async () => {
  const zeros = { figures: { ...report.figures, total: 0 }, money: { ...report.money, incomeSantim: 0, expensesSantim: 0 } };
  load.loadReport.mockResolvedValue({ ...report, ...zeros, unpaid: [] });
  loadFirstThing.mockResolvedValueOnce({ screen: "reports", start: "write-expense", waitsFor: null });
  await open();
  expect(screen.getByRole("heading", { name: "No numbers yet" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Money" })).not.toBeInTheDocument();
});

it("is only for those who see the reports", async () => {
  load.requireWorkspace.mockRejectedValue(new Error("not found"));
  await expect(open()).rejects.toThrow("not found");
  expect(load.requireWorkspace).toHaveBeenCalledWith("seeReports");
  expect(load.loadReport).not.toHaveBeenCalled();
});

it("shows the accountant who owes, without bookings they can't open (MED-64)", async () => {
  load.requireWorkspace.mockResolvedValue({ organizationId: "o1", role: "accountant", seesReports: false });
  await open();
  const section = screen.getByRole("region", { name: "Still to pay" });
  expect(section).toHaveTextContent(/ETB/);
  expect(section.querySelector("a")).toBeNull();
});
