import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListedEvent } from "@/lib/organizations/workspace-queries";

const requireWorkspace = vi.fn();
const load = { loadCalendar: vi.fn(), loadDayBoard: vi.fn(), loadNextUp: vi.fn(), loadSpaces: vi.fn(), loadSpacesInUse: vi.fn(), loadWorkspaceEvents: vi.fn(), loadWorkspaceSeries: vi.fn(), loadFilterChoices: vi.fn(), loadWorkspaceBookings: vi.fn() };
const pathname = vi.fn(() => "/partner");
const loadFirstThing = vi.fn(async (): Promise<object | null> => null);
vi.mock("@/lib/organizations/first-thing-service", () => ({ loadFirstThing }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace, ...load }));
const isPublicSideOpen = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/public-side", () => ({ isPublicSideOpen }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("next/navigation", () => ({
  usePathname: pathname,
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("@/app/(partner)/partner/settings/actions", () => ({ changeRoleAction: vi.fn(), inviteStaffAction: vi.fn(), removeStaffAction: vi.fn(), signOutStaffAction: vi.fn(), withdrawInviteAction: vi.fn() }));
vi.mock("@/app/(partner)/partner/settings/space-actions", () => ({ addSpaceAction: vi.fn(), renameSpaceAction: vi.fn(), retireSpaceAction: vi.fn(), restoreSpaceAction: vi.fn() }));
vi.mock("@/app/(partner)/partner/settings/setup-actions", () => ({ savePlaceAction: vi.fn() }));
vi.mock("@/app/(app)/settings/_components/settings-sections", () => ({
  Section: ({ title, children }: { title: string; children: React.ReactNode }) => <section aria-label={title}>{children}</section>,
}));

const { Calendar } = await import("@/app/(partner)/partner/_components/calendar");
const { WorkspaceNav } = await import("@/app/(partner)/partner/_components/workspace-nav");
const { EventsList } = await import("@/app/(partner)/partner/events/_components/events-list");
const { BookingsList } = await import("@/app/(partner)/partner/bookings/_components/bookings-list");
const { SettingsMenu } = await import("@/app/(partner)/partner/settings/_components/settings-menu");
const { VenueSection } = await import("@/app/(partner)/partner/settings/_components/venue-section");
const { parseEventsFilter } = await import("@/lib/organizations/event-filter");
const { monthWeeks, weekDays } = await import("@/lib/organizations/calendar");

const NOW = new Date("2026-12-22T12:00:00Z");
const PARTNER = { organizationId: "o1", organizationName: "Bole pitch", role: "owner", seesReports: false, pausedAt: null };
const PITCH = { id: "00000000-0000-4000-8000-000000000005", organizationId: "o1", name: "Far pitch", hourlyRateSantim: null, retiredAt: null, createdAt: NOW };
const EVENT: ListedEvent = {
  id: "e1",
  title: "Friday 5-a-side",
  venue: "Bole pitch",
  startsAt: new Date("2026-12-25T13:00:00Z"),
  durationMinutes: 90,
  capacity: 10,
  priceSantim: 0,
  cancelledAt: null,
  salesPausedAt: null,
  reviewHeldAt: null,
  visibility: "private",
  seriesId: null,
  isRental: false,
  renterName: null,
  spotsTaken: 4,
  spaceName: null,
  kind: "5-a-side",
  area: "Bole",
  arrived: 0,
  collectedSantim: 0,
  note: null,
};
const SERIES_ID = "00000000-0000-4000-8000-000000000001";
const params = (values: Record<string, string> = {}) => ({ searchParams: Promise.resolve(values) });
/** Some links are there twice: in the menu phones open, and written out on a computer. */
const linkTo = (name: string) => [...new Set(screen.getAllByRole("link", { name }).map((link) => link.getAttribute("href")))];
const page = (items: object[], number = 1, hasNextPage = false) => ({ items, page: number, hasNextPage });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  requireWorkspace.mockResolvedValue(PARTNER);
  load.loadFilterChoices.mockResolvedValue({ kinds: ["5-a-side"], series: [], spaces: [] });
  load.loadSpaces.mockResolvedValue([]);
  load.loadCalendar.mockResolvedValue({ weeks: [weekDays("2026-12-21")], days: new Map() });
  load.loadDayBoard.mockResolvedValue({ pitches: [], events: [], elsewhere: [] });
  load.loadNextUp.mockResolvedValue(null);
  load.loadSpacesInUse.mockResolvedValue([]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("the calendar", () => {
  it("shows the month's events with links to each, to the rest of a busy day and to other months", async () => {
    load.loadCalendar.mockResolvedValue({ weeks: monthWeeks("2026-12"), days: new Map([["2026-12-25", { events: [EVENT], total: 6 }]]) });
    render(await Calendar(params({ month: "2026-12" })));
    expect(load.loadCalendar).toHaveBeenCalledWith({ organizationId: "o1", spaceId: null, span: { month: "2026-12" }, now: NOW });
    expect(screen.getByRole("link", { name: /Friday 5-a-side/ })).toHaveAttribute("href", "/partner/events/e1");
    expect(screen.getByText("4 of 10 booked")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See everything on/ })).toHaveTextContent("5 more");
    expect(screen.getByRole("link", { name: /See everything on/ })).toHaveAttribute("href", "/partner?day=2026-12-25");
    expect(screen.getByRole("link", { name: "Next month" })).toHaveAttribute("href", "/partner?month=2027-01");
    expect(screen.getByRole("link", { name: "Add event" })).toHaveAttribute("href", "/partner/events/new");
    expect(screen.queryByRole("link", { name: "This month" })).not.toBeInTheDocument();
  });

  it("shows each day's Ethiopian date, and opens the week from the month (MED-56)", async () => {
    load.loadCalendar.mockResolvedValue({ weeks: monthWeeks("2026-12"), days: new Map() });
    render(await Calendar(params({ month: "2026-12" })));
    expect(screen.getByText("Hedar – Tahsas 2019")).toBeInTheDocument();
    expect(screen.getByText("Tahsas 16").closest("time")).toHaveAttribute("datetime", "2026-12-25");
    for (const link of screen.getAllByRole("link", { name: "Month" })) expect(link).toHaveAttribute("aria-current", "page");
    expect(linkTo("Week")).toEqual(["/partner?week=2026-12-21"]);
  });

  it("shows a week with its busy and free days (MED-56)", async () => {
    const clash = { ...EVENT, id: "e2", title: "Far pitch rental", startsAt: new Date("2026-12-25T13:30:00Z") };
    load.loadCalendar.mockResolvedValue({ weeks: [weekDays("2026-12-21")], days: new Map([["2026-12-25", { events: [EVENT, clash], total: 42 }]]) });
    render(await Calendar(params({ week: "2026-12-25" })));
    expect(load.loadCalendar).toHaveBeenCalledWith({ organizationId: "o1", spaceId: null, span: { monday: "2026-12-21" }, now: NOW });
    expect(screen.getByRole("heading", { level: 1, name: /Dec 21\s–\s27, 2026$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /4:00\s–\s5:30\sPM.*Friday 5-a-side.*4 of 10 booked/ })).toHaveAttribute("href", "/partner/events/e1");
    expect(screen.getByRole("link", { name: /Far pitch rental/ })).toHaveAttribute("href", "/partner/events/e2");
    expect(screen.getByRole("link", { name: /See everything on/ })).toHaveTextContent("40 more");
    expect(screen.getAllByText("Nothing scheduled")).toHaveLength(6);
    expect(screen.getByRole("link", { name: "Previous week" })).toHaveAttribute("href", "/partner?week=2026-12-14");
    expect(screen.getByRole("link", { name: "Next week" })).toHaveAttribute("href", "/partner?week=2026-12-28");
    expect(linkTo("Month")).toEqual(["/partner?month=2026-12"]);
    expect(screen.queryByRole("link", { name: "This week" })).not.toBeInTheDocument();
  });

  it("says an empty week is empty, and leads back to this one (MED-56)", async () => {
    load.loadCalendar.mockResolvedValue({ weeks: [weekDays("2027-02-01")], days: new Map() });
    render(await Calendar(params({ week: "2027-02-01" })));
    expect(screen.getByText("Nothing scheduled this week.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "This week" })).toHaveAttribute("href", "/partner?week=2026-12-21");
  });

  it("narrows to one pitch, and keeps it from month to month and in a full day's list (MED-58)", async () => {
    const event = { ...EVENT, spaceName: "Far pitch" };
    load.loadCalendar.mockResolvedValue({ weeks: [weekDays("2026-12-21")], days: new Map([["2026-12-25", { events: [event], total: 41 }]]) });
    load.loadSpaces.mockResolvedValue([PITCH, { ...PITCH, id: "p2", name: "Old pitch", retiredAt: NOW }]);
    render(await Calendar(params({ week: "2026-12-21", pitch: PITCH.id })));
    expect(load.loadCalendar).toHaveBeenCalledWith(expect.objectContaining({ spaceId: PITCH.id }));
    const pitches = within(screen.getAllByRole("navigation", { name: "Pitch or room" })[0]);
    expect(pitches.getByRole("link", { current: "page" })).toHaveTextContent("Far pitch");
    expect(pitches.getByRole("link", { name: "All" })).toHaveAttribute("href", "/partner?week=2026-12-21");
    expect(pitches.queryByRole("link", { name: "Old pitch" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next week" })).toHaveAttribute("href", `/partner?week=2026-12-28&pitch=${PITCH.id}`);
    expect(linkTo("Month")).toEqual([`/partner?month=2026-12&pitch=${PITCH.id}`]);
    expect(screen.getByRole("link", { name: /See everything on/ })).toHaveAttribute("href", `/partner?day=2026-12-25&pitch=${PITCH.id}`);
    expect(screen.getByText(/Far pitch · 4 of 10 booked/)).toBeInTheDocument();
  });

  it("says an empty month is empty, and a paused partner can't add to it", async () => {
    requireWorkspace.mockResolvedValue({ ...PARTNER, pausedAt: NOW });
    load.loadCalendar.mockResolvedValue({ weeks: monthWeeks("2027-02"), days: new Map() });
    render(await Calendar(params({ month: "2027-02" })));
    expect(screen.getByText("Nothing scheduled this month.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "This month" })).toHaveAttribute("href", "/partner?month=2026-12");
    expect(screen.queryByRole("link", { name: "Add event" })).not.toBeInTheDocument();
  });

  it("opens on today: what is next, then the rest of the day (MED-95)", async () => {
    const next = { ...EVENT, startsAt: new Date("2026-12-22T13:00:00Z"), spaceId: null, spaceName: "Near pitch" };
    const rented = { ...next, id: "r1", isRental: true, renterName: "Kebede Worku", startsAt: new Date("2026-12-22T15:00:00Z"), priceSantim: 200_000, collectedSantim: 50_000 };
    const over = { ...next, id: "e0", title: "Morning run", startsAt: new Date("2026-12-22T04:00:00Z") };
    load.loadDayBoard.mockResolvedValue({ pitches: [], events: [over, next, rented], elsewhere: [] });
    load.loadNextUp.mockResolvedValue(next);
    load.loadCalendar.mockResolvedValue({ weeks: [weekDays("2026-12-21")], days: new Map([["2026-12-22", { events: [over, next, rented], total: 3 }]]) });
    render(await Calendar({ ...params(), notice: <p>One step left</p> }));

    expect(load.loadDayBoard).toHaveBeenCalledWith({ organizationId: "o1", spaceId: null, day: "2026-12-22", now: NOW });
    expect(screen.getByRole("heading", { level: 1, name: /^Calendar:\s?Tuesday, Dec 22$/ })).toBeInTheDocument();
    expect(screen.getByText("Tahsas 13 · 3 on the calendar")).toBeInTheDocument();
    const card = within(screen.getByRole("region", { name: "Friday 5-a-side" }));
    expect(card.getByText(/^Next, at 4:00\sPM$/)).toBeInTheDocument();
    expect(card.getByText(/^Near pitch, until 5:30\sPM$/)).toBeInTheDocument();
    expect(card.getByRole("link", { name: "Check in" })).toHaveAttribute("href", "/partner/events/e1/check-in");
    expect(within(screen.getByRole("region", { name: "Later today" })).getByRole("listitem")).toHaveTextContent(/Kebede Worku.*1,500 ETB to pay/);
    expect(within(screen.getByRole("region", { name: "Earlier today" })).getByRole("listitem")).toHaveTextContent(/Morning run.*4 of 10$/);
    expect(screen.getByText("One step left")).toBeInTheDocument();
    const week = within(screen.getByRole("navigation", { name: "Week" }));
    expect(week.getByRole("link", { current: "page" })).toHaveAccessibleName("Tue, Dec 22, 3 on the calendar");
    expect(week.getByRole("link", { name: "Wed, Dec 23, Nothing scheduled" })).toHaveAttribute("href", "/partner?day=2026-12-23");
    expect(week.getByRole("link", { name: "Next week" })).toHaveAttribute("href", "/partner?day=2026-12-29");
  });

  it("says what is on now, and which day the next thing is on", async () => {
    load.loadNextUp.mockResolvedValue({ ...EVENT, startsAt: new Date("2026-12-22T11:30:00Z"), spaceId: null });
    const { unmount } = render(await Calendar(params()));
    expect(screen.getByText(/^On now, until 4:00\sPM$/)).toBeInTheDocument();
    unmount();
    load.loadNextUp.mockResolvedValue({ ...EVENT, spaceId: null });
    render(await Calendar(params()));
    expect(screen.getByText(/^Next, Fri, Dec 25 at 4:00\sPM$/)).toBeInTheDocument();
  });
});

describe("before there ever was anything (MED-83)", () => {
  beforeEach(() => {
    load.loadCalendar.mockResolvedValue({ weeks: monthWeeks("2026-12"), days: new Map() });
    load.loadSpaces.mockResolvedValue([PITCH]);
    load.loadSpacesInUse.mockResolvedValue([PITCH]);
  });

  it("starts the calendar with one pitch booking, and keeps the other way in", async () => {
    loadFirstThing.mockResolvedValueOnce({ screen: "calendar", start: "book-pitch", waitsFor: null });
    render(await Calendar(params()));
    expect(screen.getByRole("heading", { name: "Your calendar is empty" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Book a pitch" }).map((link) => link.getAttribute("href"))).toEqual(["/partner/bookings/new"]);
    expect(screen.getByRole("link", { name: "Add event" })).toBeInTheDocument();
    expect(screen.queryByText("Nothing scheduled this month.")).not.toBeInTheDocument();
  });

  it("leads the owner to the place first, without a button that can't work yet", async () => {
    loadFirstThing.mockResolvedValueOnce({ screen: "calendar", start: "set-place", waitsFor: null });
    render(await Calendar(params()));
    expect(screen.getByRole("link", { name: "Set the venue's place" })).toHaveAttribute("href", "/partner/settings/place");
    expect(screen.queryByRole("link", { name: "Book a pitch" })).not.toBeInTheDocument();
  });

  it("tells staff to ask the owner, with nothing to press", async () => {
    load.loadWorkspaceBookings.mockResolvedValue(page([]));
    loadFirstThing.mockResolvedValueOnce({ screen: "bookings", start: null, waitsFor: "pitches" });
    render(await BookingsList(params()));
    expect(screen.getByText(/Ask the owner to add one in Settings/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("asks for a first event without filters for a list that has nothing", async () => {
    load.loadWorkspaceEvents.mockResolvedValue(page([]));
    loadFirstThing.mockResolvedValueOnce({ screen: "events", start: "add-event", waitsFor: null });
    render(await EventsList(params()));
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/partner/events/new"]);
  });
});

describe("a day of every pitch (MED-61)", () => {
  const OTHER = { ...PITCH, id: "00000000-0000-4000-8000-000000000006", name: "Near pitch" };
  const rental = { ...EVENT, id: "r1", title: "Pitch booking", isRental: true, renterName: "Kebede Worku", capacity: 1, spotsTaken: 1, priceSantim: 300_000, collectedSantim: 100_000, spaceName: "Far pitch", spaceId: PITCH.id };
  const meeting = { ...EVENT, id: "e9", title: "Coaches' meeting", spaceId: null };
  const board = {
    pitches: [
      {
        space: PITCH,
        open: { from: 480, to: 1440 },
        blocks: [
          { kind: "free", from: 900, to: 960, minutes: 60 },
          { kind: "event", from: 960, to: 1050, event: rental },
          { kind: "free", from: 1050, to: 1080, minutes: 30 },
          { kind: "closed", from: 1080, to: 1440, reason: "New lights" },
        ],
      },
      { space: OTHER, open: null, blocks: [] },
    ],
    events: [rental, meeting],
    elsewhere: [meeting],
  };
  beforeEach(() => {
    load.loadSpaces.mockResolvedValue([PITCH, OTHER]);
    load.loadDayBoard.mockResolvedValue(board);
  });

  it("shows who has each pitch, what they still owe, and the free hours to book", async () => {
    render(await Calendar(params({ day: "2026-12-25" })));
    expect(load.loadDayBoard).toHaveBeenCalledWith({ organizationId: "o1", spaceId: null, day: "2026-12-25", now: NOW });
    expect(screen.getByText(/^Open 8:00\sAM to 12:00\sAM$/)).toBeInTheDocument();
    const list = within(screen.getByRole("region", { name: "Day" }));
    expect(list.getAllByRole("listitem").map((row) => row.textContent)).toEqual([expect.stringMatching(/Kebede Worku.*2,000 ETB to pay$/), expect.stringMatching(/Coaches' meeting.*4 of 10$/)]);
    const pitches = within(screen.getByRole("region", { name: "Free hours" }));
    expect(pitches.getByRole("link", { name: /Kebede Worku.*2,000 ETB to pay/ })).toHaveAttribute("href", "/partner/events/r1");
    expect(screen.getByRole("link", { name: /^Book Far pitch at 3:00\sPM$/ })).toHaveAttribute("href", `/partner/bookings/new?pitch=${PITCH.id}&day=2026-12-25&time=15%3A00`);
    expect(screen.getByRole("link", { name: /^Book Far pitch at 5:30\sPM$/ })).toHaveAttribute("href", `/partner/bookings/new?pitch=${PITCH.id}&day=2026-12-25&time=17%3A30&minutes=30`);
    expect(screen.getByText("Closed: New lights")).toBeInTheDocument();
    expect(screen.getByText("Closed all day")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Not on a pitch" })).getByRole("link")).toHaveAttribute("href", "/partner/events/e9");
    expect(screen.getByRole("link", { name: "Book a pitch" })).toHaveAttribute("href", "/partner/bookings/new?day=2026-12-25");
    expect(linkTo("Week")).toEqual(["/partner?week=2026-12-21"]);
    expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute("href", "/partner");
  });

  it("offers no hours while the partner is paused", async () => {
    requireWorkspace.mockResolvedValue({ ...PARTNER, pausedAt: NOW });
    render(await Calendar(params({ day: "2026-12-25" })));
    expect(screen.getAllByRole("link", { name: /Kebede Worku/ })).not.toHaveLength(0);
    expect(screen.queryByRole("link", { name: /^Book/ })).not.toBeInTheDocument();
  });

  it("tells whoever can add pitches to do it when there are none", async () => {
    load.loadSpaces.mockResolvedValue([]);
    load.loadDayBoard.mockResolvedValue({ pitches: [], events: [], elsewhere: [] });
    const { unmount } = render(await Calendar(params({ day: "2026-12-25" })));
    expect(screen.getByText("Add your pitches in Settings to see their free hours here.")).toBeInTheDocument();
    unmount();
    requireWorkspace.mockResolvedValue({ ...PARTNER, role: "manager" });
    render(await Calendar(params({ day: "2026-12-25" })));
    expect(screen.getByText(/^Ask the owner to add your pitches/)).toBeInTheDocument();
  });

  it("names the guest of a rented pitch in the week, and opens a day from its date", async () => {
    load.loadCalendar.mockResolvedValue({ weeks: [weekDays("2026-12-21")], days: new Map([["2026-12-25", { events: [rental], total: 1 }]]) });
    render(await Calendar(params({ week: "2026-12-21" })));
    expect(screen.getByRole("link", { name: /Kebede Worku.*Far pitch$/ })).toHaveAttribute("href", "/partner/events/r1");
    expect(screen.getByRole("link", { name: /Dec 25/ })).toHaveAttribute("href", "/partner?day=2026-12-25");
  });
});

describe("the lists", () => {
  it("shows events with their state, and keeps the view while paging", async () => {
    load.loadWorkspaceEvents.mockResolvedValue(page([EVENT, { ...EVENT, id: "e2", title: "Off", visibility: "link", cancelledAt: NOW }], 1, true));
    render(await EventsList(params({ view: "past" })));
    expect(load.loadWorkspaceEvents).toHaveBeenCalledWith({ organizationId: "o1", filter: parseEventsFilter({ view: "past" }), page: 1, now: NOW });
    expect(within(screen.getAllByRole("listitem")[1]).getByText("Cancelled")).toBeInTheDocument();
    expect(screen.getByText(/· Private$/)).toBeInTheDocument();
    expect(screen.getByText(/· Link only$/)).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toContain("/partner/events?view=past&page=2");
  });

  it("doesn't say who can see an event while the public side is off", async () => {
    isPublicSideOpen.mockResolvedValueOnce(false);
    load.loadWorkspaceEvents.mockResolvedValue(page([{ ...EVENT, visibility: "public" }]));
    render(await EventsList(params({})));
    expect(screen.getByRole("link", { name: EVENT.title })).toBeInTheDocument();
    expect(screen.queryByText(/· Public/)).not.toBeInTheDocument();
  });

  it("shows one day picked in the calendar", async () => {
    load.loadWorkspaceEvents.mockResolvedValue(page([]));
    render(await EventsList(params({ from: "2026-12-25", to: "2026-12-25" })));
    expect(load.loadWorkspaceEvents).toHaveBeenCalledWith(expect.objectContaining({ filter: parseEventsFilter({ from: "2026-12-25", to: "2026-12-25" }) }));
    expect(screen.getByRole("heading", { name: "Events on Dec 25, 2026" })).toBeInTheDocument();
    expect(screen.getByText("No events match")).toBeInTheDocument();
    // The day can be past or still to come, so there is nothing to switch.
    expect(screen.queryByRole("navigation", { name: "Which events" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear search and filters" })).toHaveAttribute("href", "/partner/events");
  });

  it("shows one series' dates with its pattern, and keeps to it while switching and paging (MED-53)", async () => {
    load.loadWorkspaceSeries.mockResolvedValue({ id: SERIES_ID, title: "Weeknight 5-a-side", repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, startsOn: "2026-12-22", endsOn: null, maxDates: 30, leftOver: [], blocked: [] });
    load.loadWorkspaceEvents.mockResolvedValue(page([{ ...EVENT, seriesId: SERIES_ID }], 1, true));
    render(await EventsList(params({ series: SERIES_ID })));
    expect(load.loadWorkspaceSeries).toHaveBeenCalledWith({ organizationId: "o1", seriesId: SERIES_ID, now: NOW });
    expect(screen.queryByText("Dates to move or cancel")).not.toBeInTheDocument();
    expect(load.loadWorkspaceEvents).toHaveBeenCalledWith(expect.objectContaining({ filter: parseEventsFilter({ series: SERIES_ID }) }));
    expect(screen.getByRole("heading", { name: "Weeknight 5-a-side" })).toBeInTheDocument();
    expect(screen.getByText("Every Tuesday and Thursday, 30 dates")).toBeInTheDocument();
    expect(screen.getByText(/· Repeats$/)).toBeInTheDocument();
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining([`/partner/events?view=past&series=${SERIES_ID}`, `/partner/events?series=${SERIES_ID}&page=2`, `/partner/events/export?series=${SERIES_ID}`, "/partner/events"]));
  });

  it("lists the dates left over from a series, to move or cancel each (MED-54)", async () => {
    const leftOver = [{ id: "e7", startsAt: EVENT.startsAt, capacity: 10, spotsTaken: 3 }];
    load.loadWorkspaceSeries.mockResolvedValue({ id: SERIES_ID, title: "Weeknight 5-a-side", repeats: "weekly", intervalWeeks: 1, weekdays: [2], monthWeek: null, startsOn: "2026-12-01", endsOn: "2026-12-21", maxDates: null, leftOver, blocked: [] });
    load.loadWorkspaceEvents.mockResolvedValue(page([]));
    render(await EventsList(params({ series: SERIES_ID })));
    const region = within(screen.getByRole("region", { name: "Dates to move or cancel" }));
    expect(region.getByRole("link", { name: /Dec 25, 4:00 PM/ })).toHaveAttribute("href", "/partner/events/e7");
    expect(region.getByText("3 of 10 booked")).toBeInTheDocument();
  });

  it("lists a series' dates that got no event because its pitch is taken (MED-58)", async () => {
    const slot = { title: "Weeknight 5-a-side", startsAt: EVENT.startsAt, durationMinutes: 90 };
    load.loadWorkspaceSeries.mockResolvedValue({ id: SERIES_ID, title: slot.title, repeats: "weekly", intervalWeeks: 1, weekdays: [5], monthWeek: null, startsOn: "2026-12-01", endsOn: null, maxDates: null, leftOver: [], blocked: [{ slot, with: { ...slot, title: "Cup" } }] });
    load.loadWorkspaceEvents.mockResolvedValue(page([]));
    render(await EventsList(params({ series: SERIES_ID })));
    expect(within(screen.getByRole("region", { name: "Dates with no event" })).getByRole("listitem")).toHaveTextContent(/Dec 25, 4:00.PM: taken by Cup/);
  });

  it("keeps the search and filters in the form, the pages and the export (MED-57)", async () => {
    load.loadFilterChoices.mockResolvedValue({ kinds: ["5-a-side", "Training"], series: [{ id: SERIES_ID, title: "Weeknight 5-a-side", repeats: "weekly", intervalWeeks: 1, weekdays: [2], monthWeek: null, startsOn: "2026-12-01", endsOn: null, maxDates: null }], spaces: [PITCH, { ...PITCH, id: "p2", name: "Old pitch", retiredAt: NOW }] });
    load.loadWorkspaceEvents.mockResolvedValue(page([EVENT], 1, true));
    render(await EventsList(params({ view: "past", q: " friday  bole ", kind: "Training", status: "cancelled" })));
    const form = within(screen.getByRole("search"));
    expect(form.getByRole("searchbox", { name: "Search by name or place" })).toHaveValue("friday bole");
    expect(form.getByRole("combobox", { name: "Type" })).toHaveValue("Training");
    expect(form.getByRole("combobox", { name: "Status" })).toHaveValue("cancelled");
    expect(form.getByRole("option", { name: "Far pitch" })).toHaveValue(PITCH.id);
    expect(form.getByRole("option", { name: "Old pitch (retired)" })).toHaveValue("p2");
    expect(form.getByRole("option", { name: "Weeknight 5-a-side · Every Tuesday" })).toHaveValue(SERIES_ID);
    const narrowed = "view=past&q=friday+bole&kind=Training&status=cancelled";
    expect(screen.getByRole("link", { name: "Upcoming" })).toHaveAttribute("href", "/partner/events?q=friday+bole&kind=Training&status=cancelled");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", `/partner/events?${narrowed}&page=2`);
    expect(screen.getByRole("link", { name: "Download as a spreadsheet" })).toHaveAttribute("href", `/partner/events/export?${narrowed}`);
  });

  it("shows who came and the note to everyone, and what was collected only to the owner (MED-57)", async () => {
    load.loadWorkspaceEvents.mockResolvedValue(page([{ ...EVENT, arrived: 3, collectedSantim: 45_000, note: "Lights failed" }]));
    const { unmount } = render(await EventsList(params()));
    expect(screen.getByText(/3 arrived/)).toBeInTheDocument();
    expect(screen.getByText(/450 ETB collected/)).toBeInTheDocument();
    unmount();
    requireWorkspace.mockResolvedValue({ ...PARTNER, role: "manager" });
    render(await EventsList(params()));
    expect(screen.getByText(/3 arrived/)).toBeInTheDocument();
    expect(screen.getByText("Lights failed")).toBeInTheDocument();
    expect(screen.queryByText(/collected/)).not.toBeInTheDocument();
  });

  it("shows who booked, and counts a lapsed hold as cancelled", async () => {
    const booking = { id: "b1", guestName: "Tirunesh", spots: 2, status: "confirmed", holdExpiresAt: null, checkedInAt: null, paid: true, event: { id: "e1", title: "Friday 5-a-side", startsAt: EVENT.startsAt, isRental: false, spaceName: null } };
    load.loadWorkspaceBookings.mockResolvedValue(page([booking, { ...booking, id: "b2", guestName: null, status: "pending", holdExpiresAt: new Date(NOW.getTime() - 1), paid: false }]));
    render(await BookingsList(params()));
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent(/Tirunesh.*Friday 5-a-side.*2 spots.*Paid/);
    expect(second).toHaveTextContent("Cancelled");
    expect(screen.queryByRole("link", { name: "Book a pitch" })).not.toBeInTheDocument();
  });

  it("shows a rented pitch by its name, without spots (MED-61)", async () => {
    load.loadSpacesInUse.mockResolvedValue([PITCH]);
    const event = { id: "r1", title: "Pitch booking", startsAt: EVENT.startsAt, isRental: true, spaceName: "Far pitch" };
    load.loadWorkspaceBookings.mockResolvedValue(page([{ id: "b1", guestName: "Kebede", spots: 1, status: "confirmed", holdExpiresAt: null, checkedInAt: null, paid: false, event }]));
    render(await BookingsList(params()));
    expect(screen.getByRole("link", { name: "Kebede" })).toHaveAttribute("href", "/partner/events/r1");
    expect(screen.getByText("Pitch booking, Far pitch")).toBeInTheDocument();
    expect(screen.queryByText(/1 spot/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book a pitch" })).toHaveAttribute("href", "/partner/bookings/new");
  });
});

it("marks the open section, including on an event's own page", () => {
  pathname.mockReturnValue("/partner/events/e1");
  render(<WorkspaceNav access={{ role: "receptionist", seesReports: false }} />);
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/partner", "/partner/events", "/partner/bookings", "/partner/guests", "/partner/settings"]);
  expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Events");
});

it("gives each role its own menu (MED-64)", () => {
  pathname.mockReturnValue("/partner/reports");
  const { rerender } = render(<WorkspaceNav access={{ role: "accountant", seesReports: false }} />);
  const menu = () => screen.getAllByRole("link").map((link) => link.textContent);
  expect(menu()).toEqual(["Reports", "Settings"]);
  rerender(<WorkspaceNav access={{ role: "manager", seesReports: false }} />);
  expect(menu()).toEqual(["Calendar", "Events", "Bookings", "Guests", "Money", "Settings"]);
  rerender(<WorkspaceNav access={{ role: "owner", seesReports: false }} />);
  expect(menu()).toEqual(["Calendar", "Events", "Bookings", "Guests", "Reports", "Settings"]);
});

it("lets a receptionist book a pitch but not add an event, and takes the accountant to the reports (MED-64)", async () => {
  load.loadSpaces.mockResolvedValue([PITCH]);
  load.loadCalendar.mockResolvedValue({ weeks: monthWeeks("2026-12"), days: new Map() });
  load.loadWorkspaceEvents.mockResolvedValue(page([{ ...EVENT, collectedSantim: 50_000 }]));
  requireWorkspace.mockResolvedValue({ ...PARTNER, role: "receptionist" });
  render(await Calendar(params()));
  expect(screen.getByRole("link", { name: "Book a pitch" })).toBeInTheDocument();
  render(await EventsList(params({ view: "past" })));
  expect(screen.queryByRole("link", { name: "Add event" })).not.toBeInTheDocument();
  expect(screen.queryByText(/500 ETB/)).not.toBeInTheDocument();
  requireWorkspace.mockResolvedValue({ ...PARTNER, role: "accountant" });
  await expect(Calendar(params())).rejects.toThrow("redirected to /partner/reports");
});

const MEMBER = { role: "manager" as const, seesReports: false, name: "Sara", email: "sara@pitch.et", joinedAt: NOW };
const OWNER_SETTINGS = {
  deal: { dealAmountSantim: 500_000, dealPeriod: "month" as const, paidUntil: "2026-12-01" },
  team: { members: [{ ...MEMBER, userId: "owner", role: "owner" as const, name: "Owner" }, { ...MEMBER, userId: "staff", seesReports: true }], invites: [{ id: "i1", role: "receptionist" as const, seesReports: false, email: "new@pitch.et", expiresAt: NOW }] },
  place: null,
  spaces: [{ ...PITCH, name: "Near pitch", hourlyRateSantim: 150_000 }, { ...PITCH, id: "p2", name: "Old pitch", retiredAt: NOW }],
};
const USER = { id: "u1", name: "Sara", email: "sara@pitch.et", createdAt: NOW };

describe("the settings menu (MED-84)", () => {
  const menu = (id: string) => within(screen.getByRole("region", { name: id })).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]);

  it("has a line for each of the owner's settings, with what's there now", () => {
    render(<SettingsMenu user={USER} access={{ role: "owner", seesReports: false }} venue={OWNER_SETTINGS} secondStep={{ isOn: false }} hasWelcome={false} now={NOW} locale="en" />);
    expect(menu("Your venue")).toEqual([
      ["Pitches and rooms1 in use", "/partner/settings/pitches"],
      ["Where you areNot set yet", "/partner/settings/place"],
      ["Staff2 people · 1 invite waiting", "/partner/settings/team"],
      [expect.stringMatching(/^Your dealPayment has been due since/), "/partner/settings/deal"],
      ["Getting paidYour bank account and the host terms", "/partner/settings/payouts"],
    ]);
    expect(menu("Your account").map(([, href]) => href)).toEqual(["name", "email", "password", "second-step", "devices", "language", "notifications", "delete"].map((name) => (name === "second-step" ? "/auth/second-step/set-up" : `/partner/settings/${name}`)));
  });

  it("shows staff their own account only, with their role first", () => {
    render(<SettingsMenu user={USER} access={{ role: "receptionist", seesReports: false }} venue={null} secondStep={null} hasWelcome now={NOW} locale="en" />);
    expect(screen.queryByRole("region", { name: "Your venue" })).not.toBeInTheDocument();
    expect(menu("Your account")[0]).toEqual(["Your roleReceptionist", "/partner/welcome"]);
    expect(menu("Your account")).toHaveLength(8);
  });
});

it("shows the owner the deal and a way to remove staff, but not themselves", () => {
  for (const setting of ["pitches", "team", "deal"] as const) {
    render(<VenueSection setting={setting} settings={OWNER_SETTINGS} tiles={{ url: "/tiles/{z}/{x}/{y}", attribution: "", maxZoom: 19, referrerPolicy: "strict-origin" }} now={NOW} locale="en" />);
  }
  expect(within(screen.getByRole("region", { name: "Your deal" })).getByText(/Payment has been due since/)).toBeInTheDocument();
  const pitches = within(screen.getByRole("region", { name: "Pitches and rooms" }));
  expect(pitches.getByText("Retire Near pitch")).toBeInTheDocument();
  expect(pitches.getByText("1,500 ETB an hour")).toBeInTheDocument();
  expect(pitches.getByRole("link", { name: "Hours, rate and closures of Near pitch" })).toHaveAttribute("href", `/partner/settings/pitches/${PITCH.id}`);
  expect(pitches.getByRole("button", { name: "Use Old pitch again" })).toBeInTheDocument();
  expect(pitches.queryByText("Retire Old pitch")).not.toBeInTheDocument();
  const staff = screen.getByRole("region", { name: "Staff" });
  // In the closed row until it's opened, and removing asks again.
  expect(within(staff).getByRole("button", { name: /everywhere$/ })).not.toBeVisible();
  fireEvent.click(within(staff).getByText("Sara"));
  fireEvent.click(within(staff).getByText("new@pitch.et"));
  expect(within(staff).getByText("Remove Sara")).toBeInTheDocument();
  expect(within(staff).getAllByRole("button", { name: /everywhere$/ }).map((button) => button.getAttribute("aria-label"))).toEqual(["Sign Sara out everywhere"]);
  expect(within(staff).queryByText("Remove Owner")).not.toBeInTheDocument();
  expect(within(staff).getByText("Manager, sees the reports · sara@pitch.et")).toBeInTheDocument();
  expect(within(staff).getByText(/^Receptionist · /)).toBeInTheDocument();
  expect(within(staff).getAllByRole("button", { name: "Save role" })).toHaveLength(1);
  expect(within(staff).getByRole("button", { name: /new@pitch\.et/ })).toBeInTheDocument();
});
