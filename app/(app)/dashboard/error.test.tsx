import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DashboardError from "@/app/(app)/dashboard/error";

describe("DashboardError", () => {
  it("says the dashboard didn't load, offers a retry and a way to keep browsing", () => {
    const reset = vi.fn();
    render(<DashboardError error={new Error("database down")} reset={reset} />);
    expect(screen.getByRole("heading", { name: "We couldn't load your dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find an event" })).toHaveAttribute("href", "/events");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });
});
