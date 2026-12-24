import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeatureFlagsProvider } from "@/components/feature-flags/provider";
import DashboardError from "@/app/(app)/dashboard/error";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useSearchParams: () => new URLSearchParams() }));

describe("DashboardError", () => {
  it("says the dashboard didn't load, offers a retry and a way to keep browsing", () => {
    const reset = vi.fn();
    render(
      <FeatureFlagsProvider initialFlags={{ public_marketplace: true }}>
        <DashboardError error={new Error("database down")} reset={reset} />
      </FeatureFlagsProvider>,
    );
    expect(screen.getByRole("heading", { name: "We couldn't load your dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find an event" })).toHaveAttribute("href", "/events");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });

  it("offers no browsing while the public side is off", () => {
    render(<DashboardError error={new Error("database down")} reset={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
