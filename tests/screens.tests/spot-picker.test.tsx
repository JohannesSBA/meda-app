import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SpotPicker } from "@/app/_components/spot-picker";
import type { EventListing } from "@/lib/events/rules";

const event: EventListing = {
  id: "test",
  title: "Test game",
  kind: "Pickup game",
  venue: "Pitch",
  area: "Bole",
  startsAt: "2026-12-19T13:00:00Z",
  durationMinutes: 60,
  priceSantim: 15000,
  capacity: 10,
  spotsLeft: 3,
};

describe("SpotPicker", () => {
  it("starts at one spot and shows the price as the total", () => {
    render(<SpotPicker event={event} />);
    expect(screen.getByRole("status")).toHaveTextContent("1");
    expect(screen.getByTestId("booking-total")).toHaveTextContent("150 ETB");
    expect(screen.getByRole("button", { name: "One spot fewer" })).toBeDisabled();
  });

  it("updates the total and stops at the spots left", async () => {
    const user = userEvent.setup();
    render(<SpotPicker event={event} />);
    const more = screen.getByRole("button", { name: "One spot more" });

    await user.click(more);
    expect(screen.getByTestId("booking-total")).toHaveTextContent("300 ETB");

    await user.click(more);
    expect(screen.getByRole("status")).toHaveTextContent("3");
    expect(screen.getByTestId("booking-total")).toHaveTextContent("450 ETB");
    expect(more).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "One spot fewer" }));
    expect(screen.getByTestId("booking-total")).toHaveTextContent("300 ETB");
  });

  it("does not let anyone book yet", () => {
    render(<SpotPicker event={event} />);
    expect(screen.getByRole("button", { name: "Booking opens soon" })).toBeDisabled();
    expect(screen.getByText(/nothing is booked or charged/i)).toBeInTheDocument();
  });
});
