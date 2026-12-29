import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const load = { requireWorkspace: vi.fn(), loadMoneyMonth: vi.fn() };
const loadFirstThing = vi.fn(async (): Promise<object | null> => null);
vi.mock("@/lib/organizations/first-thing-service", () => ({ loadFirstThing }));
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace: load.requireWorkspace }));
vi.mock("@/lib/money/service", () => ({ loadMoneyMonth: load.loadMoneyMonth }));
vi.mock("@/app/(partner)/partner/money/actions", () => ({ removeMoneyAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/partner/money",
}));

const { MoneyMonth } = await import("@/app/(partner)/partner/money/_components/money-month");
const { WorkspaceNav } = await import("@/app/(partner)/partner/_components/workspace-nav");

const open = async (values: Record<string, string> = {}) => render(await MoneyMonth({ searchParams: Promise.resolve(values) }));
const expense = { id: "m1", kind: "expense", category: "maintenance", amountSantim: 350_000, method: "bank_transfer", day: "2026-12-20", note: "New goal nets", spaceName: "Near pitch", recordedBy: "Tigist" };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z"), toFake: ["Date"] });
  load.requireWorkspace.mockResolvedValue({ organizationId: "o1", role: "owner", seesReports: false });
  load.loadMoneyMonth.mockResolvedValue({ entries: [expense], totals: { bookingsSantim: 200_000, incomeSantim: 0, expensesSantim: 350_000, leftSantim: -150_000 } });
});

it("shows the owner a month's totals and each entry", async () => {
  await open();
  expect(load.loadMoneyMonth).toHaveBeenCalledWith({ organizationId: "o1", month: "2026-12" });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Left over in December 2026 −1,500 ETB");
  expect(screen.getByText("Came in").nextSibling).toHaveTextContent("2,000 ETB");
  expect(screen.getByText("Spent").nextSibling).toHaveTextContent("3,500 ETB");
  // Nothing but bookings came in, so there is nothing to tell apart.
  expect(screen.queryByText(/other income\./)).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 3, name: "Sunday, Dec 20" })).toBeInTheDocument();
  const row = screen.getByRole("listitem");
  expect(row).toHaveTextContent(/Maintenance, Near pitch/);
  expect(row).toHaveTextContent(/New goal nets/);
  // Removing takes a second step, in the opened row.
  const remove = { name: "Remove Maintenance, 3,500 ETB" };
  expect(within(row).getByRole("button", remove)).not.toBeVisible();
  await userEvent.click(within(row).getByText("Maintenance, Near pitch"));
  expect(within(row).getByRole("button", remove)).toBeVisible();
  expect(within(row).getByText("Added by Tigist")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Add expense" })).toHaveAttribute("href", "/partner/money/new?kind=expense");
});

it("offers the months around the shown one, and says when one is empty", async () => {
  load.loadMoneyMonth.mockResolvedValue({ entries: [], totals: { bookingsSantim: 0, incomeSantim: 0, expensesSantim: 0, leftSantim: 0 } });
  await open({ month: "2026-01" });
  const menu = screen.getByLabelText("Month: January 2026");
  await userEvent.click(menu);
  expect(screen.getByRole("link", { name: "December 2025" })).toHaveAttribute("href", "/partner/money?month=2025-12");
  expect(screen.getByRole("link", { name: "February 2026" })).toHaveAttribute("href", "/partner/money?month=2026-02");
  // The way back to now is always there.
  expect(screen.getByRole("link", { name: "December 2026" })).toHaveAttribute("href", "/partner/money");
  expect(screen.getByText("Nothing written down for this month.")).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Left over in January 2026 0 ETB");
});

it("asks for a first expense, once, while nothing was ever written down (MED-83)", async () => {
  load.loadMoneyMonth.mockResolvedValue({ entries: [], totals: { bookingsSantim: 200_000, incomeSantim: 0, expensesSantim: 0, leftSantim: 200_000 } });
  loadFirstThing.mockResolvedValueOnce({ screen: "money", start: "write-expense", waitsFor: null });
  await open();
  expect(screen.getByRole("link", { name: "Write down an expense" })).toHaveAttribute("href", "/partner/money/new?kind=expense");
  expect(screen.queryByRole("link", { name: "Add expense" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Add income" })).toBeInTheDocument();
  expect(screen.queryByText("Nothing written down for this month.")).not.toBeInTheDocument();
});

it("shows a manager without the reports what was written down, and no totals (MED-64)", async () => {
  const manager = { role: "manager", seesReports: false } as const;
  load.requireWorkspace.mockResolvedValue({ organizationId: "o1", ...manager });
  await open();
  expect(load.requireWorkspace).toHaveBeenCalledWith("recordMoney");
  expect(screen.getByRole("listitem")).toHaveTextContent(/Maintenance, Near pitch/);
  expect(screen.getByRole("link", { name: "Add expense" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Money: December 2026");
  expect(screen.queryByText(/Left over|Came in|Spent/)).not.toBeInTheDocument();
  expect(screen.queryByText("−1,500 ETB")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Overview" })).not.toBeInTheDocument();
});

it("is its own section in the menu only for those who don't see the reports", () => {
  const { rerender } = render(<WorkspaceNav access={{ role: "manager", seesReports: false }} />);
  expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Money" })).toHaveAttribute("aria-current", "page");
  rerender(<WorkspaceNav access={{ role: "manager", seesReports: true }} />);
  expect(screen.queryByRole("link", { name: "Money" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page");
});
