import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminMenu } from "@/app/(app)/admin/_components/admin-menu";

vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));

describe("AdminMenu", () => {
  it("puts what waits for an answer first, with how many", () => {
    render(<AdminMenu waiting={{ refunds: 0, payouts: 3, reports: 0, reviews: 1 }} locale="en" />);
    const rows = within(screen.getByRole("region", { name: "Waiting for you" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["Payouts to check3", "Events to check1", "RefundsNothing", "Reported eventsNothing"]);
  });

  it("leads to every other admin page", () => {
    render(<AdminMenu waiting={{ refunds: 0, payouts: 0, reports: 0, reviews: 0 }} locale="en" />);
    const pages = within(screen.getByRole("region", { name: "Look after" })).getAllByRole("link");
    expect(pages.map((link) => link.getAttribute("href"))).toEqual(["/admin/partners", "/admin/groups", "/admin/security", "/admin/feature-flags"]);
  });
});
