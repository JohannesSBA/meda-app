import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/events/[eventId]/check-in/actions", () => ({ checkInAction: vi.fn() }));
const { CheckInDesk } = await import("@/app/(app)/events/[eventId]/check-in/_components/check-in-desk");

const guests = [
  { bookingId: "a", name: "Abebe Bikila", spots: 2, checkedIn: false },
  { bookingId: "b", name: "Tirunesh Dibaba", spots: 1, checkedIn: true },
  { bookingId: "c", name: null, spots: 1, checkedIn: false },
];

describe("CheckInDesk", () => {
  it("lists guests with a check-in button for those not yet in", () => {
    render(<CheckInDesk eventId="e" guests={guests} />);
    expect(screen.getByRole("button", { name: "Check in Abebe Bikila" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check in Guest without a name" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check in Tirunesh Dibaba" })).not.toBeInTheDocument();
    expect(screen.getByText("Checked in")).toBeInTheDocument();
  });

  it("finds guests by name", () => {
    render(<CheckInDesk eventId="e" guests={guests} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "tiru" } });
    expect(screen.getByText("Tirunesh Dibaba")).toBeInTheDocument();
    expect(screen.queryByText("Abebe Bikila")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name" }), { target: { value: "zzz" } });
    expect(screen.getByText("Nobody by that name.")).toBeInTheDocument();
  });

  it("explains when the browser can't scan, so the host types the code", () => {
    render(<CheckInDesk eventId="e" guests={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Scan a ticket" }));
    expect(screen.getByText(/can't scan codes/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Ticket code" })).toBeInTheDocument();
    expect(screen.getByText("No confirmed guests yet.")).toBeInTheDocument();
  });
});
