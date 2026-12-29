import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TicketError from "@/app/(app)/tickets/[bookingId]/error";

describe("TicketError", () => {
  it("says the ticket didn't load, reassures the guest, and retries", () => {
    const reset = vi.fn();
    render(<TicketError error={new Error("database down")} reset={reset} />);
    expect(screen.getByRole("heading", { name: "We couldn't load your ticket" })).toBeInTheDocument();
    expect(screen.getByText(/Your booking is safe/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your events" })).toHaveAttribute("href", "/my-events");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });
});
