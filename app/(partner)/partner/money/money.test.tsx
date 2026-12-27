import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const load = { requireWorkspace: vi.fn(), loadMoneyMonth: vi.fn() };
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace: load.requireWorkspace }));
vi.mock("@/lib/money/service", () => ({ loadMoneyMonth: load.loadMoneyMonth }));
vi.mock("@/app/(partner)/partner/money/actions", () => ({ removeMoneyAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  usePathname: () => "/partner/money",
}));

const { MoneyMonth } = await import("@/app/(partner)/partner/money/_components/money-month");
const { WorkspaceNav } = await import("@/app/(partner)/partner/_components/workspace-nav");

const open = async (values: Record<string, string> = {}) => render(await MoneyMonth({ searchParams: Promise.resolve(values) }));
const expense = { id: "m1", kind: "expense", category: "maintenance", amountSantim: 350_000, method: "bank_transfer", day: "2026-12-20", note: "New goal nets", spaceName: "Near pitch", recordedBy: "Tigist" };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00Z"), toFake: ["Date"] });
  load.requireWorkspace.mockResolvedValue({ organizationId: "o1", role: "owner" });
  load.loadMoneyMonth.mockResolvedValue({ entries: [expense], totals: { bookingsSantim: 200_000, incomeSantim: 0, expensesSantim: 350_000, leftSantim: -150_000 } });
});

it("shows the owner a month's totals and each entry", async () => {
  await open();
  expect(load.loadMoneyMonth).toHaveBeenCalledWith({ organizationId: "o1", month: "2026-12" });
  expect(screen.getByText("Left over").nextSibling).toHaveTextContent("−1,500 ETB");
  const row = screen.getByRole("listitem");
  expect(row).toHaveTextContent(/Maintenance, Near pitch/);
  expect(row).toHaveTextContent(/New goal nets/);
  expect(within(row).getByRole("button", { name: "Remove Maintenance, 3,500 ETB" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Add expense" })).toHaveAttribute("href", "/partner/money/new?kind=expense");
  // This month is the last one there is.
  expect(screen.queryByRole("link", { name: "Next month" })).not.toBeInTheDocument();
});

it("goes from month to month, and says when one is empty", async () => {
  load.loadMoneyMonth.mockResolvedValue({ entries: [], totals: { bookingsSantim: 0, incomeSantim: 0, expensesSantim: 0, leftSantim: 0 } });
  await open({ month: "2026-01" });
  expect(screen.getByRole("link", { name: "Previous month" })).toHaveAttribute("href", "/partner/money?month=2025-12");
  expect(screen.getByRole("link", { name: "Next month" })).toHaveAttribute("href", "/partner/money?month=2026-02");
  expect(screen.getByText("Nothing written down for this month.")).toBeInTheDocument();
  expect(screen.getByText("Left over").nextSibling).toHaveTextContent("0 ETB");
});

it("is not found for staff, whose menu doesn't have it either", async () => {
  load.requireWorkspace.mockResolvedValue({ organizationId: "o1", role: "staff" });
  await expect(open()).rejects.toThrow("not found");
  const { rerender } = render(<WorkspaceNav showsReports={false} />);
  expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
  rerender(<WorkspaceNav showsReports />);
  expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page");
});
