import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DaySchedule } from "@/app/_components/day-schedule";
import { groupEventsByDay } from "@/lib/events/rules";
import { SAMPLE_EVENTS } from "@/lib/sample-events";

const days = groupEventsByDay(SAMPLE_EVENTS);

describe("DaySchedule", () => {
  it("shows every day by default", () => {
    render(<DaySchedule days={days} />);
    expect(screen.getByRole("button", { name: "All days" })).toHaveAttribute("aria-pressed", "true");
    for (const day of days) {
      expect(screen.getByRole("heading", { level: 3, name: day.weekday })).toBeInTheDocument();
    }
  });

  it("shows only the chosen day and can go back to all", async () => {
    const user = userEvent.setup();
    render(<DaySchedule days={days} />);

    await user.click(screen.getByRole("button", { name: "Sunday" }));
    expect(screen.getByRole("button", { name: "Sunday" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { level: 3, name: "Sunday" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3, name: "Saturday" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "All days" }));
    expect(screen.getByRole("heading", { level: 3, name: "Saturday" })).toBeInTheDocument();
  });

  it("shows time in EAT, price and spots with each event", () => {
    render(<DaySchedule days={days} />);
    const saturday = screen.getByRole("region", { name: "Saturday" });
    const row = within(saturday).getByText("Saturday 5-a-side").closest("li");
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText("4:00 PM")).toBeInTheDocument();
    expect(cells.getByText("EAT")).toBeInTheDocument();
    expect(cells.getByText("150 ETB")).toBeInTheDocument();
    expect(cells.getByText("4 spots left")).toBeInTheDocument();
  });

  it("marks a full event", () => {
    render(<DaySchedule days={days} />);
    const row = screen.getByText("Under-15 training").closest("li") as HTMLElement;
    expect(within(row).getByText("Full")).toBeInTheDocument();
    expect(within(row).getByText("Free")).toBeInTheDocument();
  });
});
