import { screen, within } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuestBooking, GuestDetails } from "@/lib/organizations/guest-queries";

const load = { loadWorkspaceGuests: vi.fn(), loadWorkspaceGuest: vi.fn() };
const editGuestAction = vi.fn();
const eraseGuestAction = vi.fn();
const seesReports = vi.fn(() => true);
const loadFirstThing = vi.fn(async (): Promise<object | null> => null);
vi.mock("@/lib/organizations/first-thing-service", () => ({ loadFirstThing }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace: async () => ({ organizationId: "o1", role: "manager", seesReports: seesReports() }), ...load }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/app/(partner)/partner/guests/[guestId]/actions", () => ({ editGuestAction, eraseGuestAction }));
vi.mock("@/app/(app)/settings/_components/settings-sections", () => ({
  Section: ({ title, children }: { title: string; children: React.ReactNode }) => <section aria-label={title}>{children}</section>,
}));

const { GuestsList } = await import("@/app/(partner)/partner/guests/_components/guests-list");
const { GuestScreen } = await import("@/app/(partner)/partner/guests/[guestId]/_components/guest-screen");

const NOW = new Date("2026-12-22T12:00:00Z");
const CONTACT = { id: "c1", name: "Kebede Worku", phone: "+251911234567", email: "kebede@example.com", notes: "Far pitch" };
const GUEST: GuestDetails = { id: "c1", contactId: "c1", name: "Kebede Worku", phone: "+251911234567", events: 3, spots: 4, arrived: 1, noShows: 2, paidSantim: 30_000, lastEventAt: new Date("2026-12-20T13:00:00Z"), contact: CONTACT };
const BOOKING: GuestBooking = {
  id: "b1",
  spots: 2,
  status: "confirmed",
  holdExpiresAt: null,
  checkedInAt: null,
  noShow: false,
  paidSantim: 0,
  recorded: [],
  event: { id: "e1", title: "Friday 5-a-side", startsAt: new Date("2026-12-25T13:00:00Z"), priceSantim: 15_000, isRental: false },
};
const page = (items: object[], number = 1, hasNextPage = false) => ({ items, page: number, hasNextPage });
const list = (values: Record<string, string> = {}) => GuestsList({ searchParams: Promise.resolve(values) });
const open = (guest: GuestDetails, items: object[] = [BOOKING], values: Record<string, string> = {}) => {
  load.loadWorkspaceGuest.mockResolvedValue({ guest, bookings: page(items, Number(values.page ?? 1)) });
  return GuestScreen({ params: Promise.resolve({ guestId: guest.id }), searchParams: Promise.resolve(values) });
};

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("the guest list", () => {
  it("shows each guest's visits, no-shows and payments, and opens them", async () => {
    load.loadWorkspaceGuests.mockResolvedValue(page([GUEST, { ...GUEST, id: "c2", contactId: "c2", name: null, phone: null, noShows: 0, paidSantim: 0 }]));
    renderWithToaster(await list());
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent(/Kebede Worku.*0911 234 567.*Dec 20, 2026.*3 bookings.*4 spots.*Paid.*300.*Checked in once.*2 no-shows/);
    expect(within(first).getByRole("link")).toHaveAttribute("href", "/partner/guests/c1");
    expect(second).toHaveTextContent("Details erased");
    expect(second).not.toHaveTextContent(/no-show|Paid/);
  });

  it("searches, and keeps the search while paging", async () => {
    load.loadWorkspaceGuests.mockResolvedValue(page([GUEST], 1, true));
    renderWithToaster(await list({ q: "  kebede " }));
    expect(load.loadWorkspaceGuests).toHaveBeenCalledWith({ organizationId: "o1", query: "kebede", page: 1, now: NOW });
    expect(screen.getByRole("searchbox", { name: "Find a guest by name or phone" })).toHaveValue("kebede");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/partner/guests?q=kebede&page=2");
    expect(screen.getByRole("link", { name: "Show every guest" })).toHaveAttribute("href", "/partner/guests");
  });

  it("tells no guests from no matches and from a page past the end", async () => {
    load.loadWorkspaceGuests.mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([], 9));
    const { unmount } = renderWithToaster(await list());
    expect(screen.getByRole("heading", { name: "No guests yet" })).toBeInTheDocument();
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    unmount();
    const second = renderWithToaster(await list({ q: "zz" }));
    expect(screen.getByRole("heading", { name: "No guest matches “zz”" })).toBeInTheDocument();
    second.unmount();
    renderWithToaster(await list({ page: "9" }));
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute("href", "/partner/guests");
  });
});

it("keeps what a guest paid in all from those who don't see totals, but not what each booking still needs", async () => {
  seesReports.mockReturnValueOnce(false).mockReturnValueOnce(false);
  load.loadWorkspaceGuests.mockResolvedValue(page([GUEST]));
  const { unmount } = renderWithToaster(await list());
  expect(screen.getByRole("listitem")).toHaveTextContent("3 bookings");
  expect(screen.getByRole("listitem")).not.toHaveTextContent("Paid");
  unmount();
  renderWithToaster(await open(GUEST, [{ ...BOOKING, paidSantim: 15_000 }]));
  expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Bookings", "Checked in", "No-shows"]);
  expect(screen.getByRole("listitem")).toHaveTextContent(/150.*on Meda/);
});

describe("a guest's page", () => {
  it("shows every event they booked and what they paid", async () => {
    renderWithToaster(
      await open(GUEST, [
        BOOKING,
        { ...BOOKING, id: "b2", paidSantim: 30_000, recorded: [{ id: "p1", amountSantim: 30_000, method: "cash", paidAt: NOW.toISOString() }], checkedInAt: NOW },
        { ...BOOKING, id: "b3", paidSantim: 30_000, noShow: true },
        { ...BOOKING, id: "b4", status: "cancelled" },
      ]),
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Kebede Worku");
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent(/Friday 5-a-side.*Dec 25, 2026.*Confirmed · 2 spots.*Not paid yet/);
    expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", "/partner/events/e1");
    expect(rows[1]).toHaveTextContent(/Checked in.*in cash/);
    expect(rows[2]).toHaveTextContent(/Didn't come.*on Meda/);
    expect(rows[3]).toHaveTextContent("Cancelled");
    expect(rows[3]).not.toHaveTextContent("paid");
    expect(screen.getByText("Paid", { selector: "dt" }).nextSibling).toHaveTextContent("300");
    expect(screen.getByRole("link", { name: "0911 234 567" })).toHaveAttribute("href", "tel:+251911234567");
  });

  it("edits the details from what is saved, and keeps what was typed when refused", async () => {
    editGuestAction.mockResolvedValue({ error: "Another of your guests has this phone number.", errors: {}, values: { name: "Kebede", phone: "0922", email: "", notes: "", spots: "" } });
    renderWithToaster(await open(GUEST));
    await userEvent.click(screen.getByText("Change details"));
    expect(screen.getByLabelText("Phone (optional)")).toHaveValue("0911 234 567");
    await userEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(editGuestAction).toHaveBeenCalledWith("c1", null, expect.any(FormData));
    expect(await findToast("Another of your guests")).toBeInTheDocument();
    expect(screen.getByLabelText("Phone (optional)")).toHaveValue("0922");
  });

  it("erases only after a second, named step", async () => {
    eraseGuestAction.mockResolvedValue(null);
    renderWithToaster(await open(GUEST));
    await userEvent.click(screen.getByText("Erase their details"));
    expect(screen.getByText(/erased for good/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Erase Kebede Worku's details" }));
    expect(eraseGuestAction).toHaveBeenCalledWith("c1", null, expect.any(FormData));
  });

  it("offers no changes for a guest with an account, or one already erased", async () => {
    const { unmount } = renderWithToaster(await open({ ...GUEST, id: "u1", contactId: null, name: null, contact: null }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Guest without a name");
    expect(screen.getByText(/their own Meda account/)).toBeInTheDocument();
    expect(screen.queryByText("Change details")).not.toBeInTheDocument();
    unmount();
    renderWithToaster(await open({ ...GUEST, name: null, phone: null, contact: { id: "c1", name: null, phone: null, email: null, notes: null } }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Details erased");
    expect(screen.queryByText("Erase their details")).not.toBeInTheDocument();
  });

  it("is not found for someone who never booked, and leads back from past the last page", async () => {
    renderWithToaster(await open(GUEST, [], { page: "4" }));
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute("href", "/partner/guests/c1");
    load.loadWorkspaceGuest.mockResolvedValue(null);
    await expect(GuestScreen({ params: Promise.resolve({ guestId: "x" }), searchParams: Promise.resolve({}) })).rejects.toThrow("not found");
  });
});
