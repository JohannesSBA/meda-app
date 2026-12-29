import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { RepeatChoice } from "@/app/(partner)/partner/events/new/_components/repeat-choice";
import { parseLaterRepeat, parseRepeat, repeatValues } from "@/lib/series/form";

function sentFrom(container: HTMLElement) {
  return parseRepeat(new FormData(container.querySelector("form") as HTMLFormElement));
}

it("asks only what the choice needs, and sends it", async () => {
  const user = userEvent.setup();
  const { container } = render(<form><RepeatChoice /></form>);
  expect(screen.getAllByRole("combobox")).toHaveLength(1);
  expect(sentFrom(container).repeats).toBe("no");

  await user.selectOptions(screen.getByLabelText("Repeats"), "On days of the week");
  await user.click(screen.getByRole("checkbox", { name: "Tuesday" }));
  await user.click(screen.getByRole("checkbox", { name: "Thursday" }));
  await user.selectOptions(screen.getByLabelText("Ends"), "After a number of dates");
  expect(screen.queryByLabelText("Which week")).not.toBeInTheDocument();
  expect(sentFrom(container)).toMatchObject({ repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], ends: "after", maxDates: "10" });

  await user.selectOptions(screen.getByLabelText("Repeats"), "Once a month");
  await user.selectOptions(screen.getByLabelText("Which week"), "Last");
  await user.selectOptions(screen.getByLabelText("Day"), "Saturday");
  await user.selectOptions(screen.getByLabelText("Ends"), "On a day");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(sentFrom(container)).toMatchObject({ repeats: "monthly", monthWeek: 5, monthDay: 6, ends: "on" });
});

it("starts from what was sent and ties each error to its field", () => {
  const values = { repeats: "weekly" as const, intervalWeeks: 2, weekdays: [], monthWeek: 1, monthDay: 1, ends: "after" as const, endsOn: "", maxDates: "1" };
  render(<RepeatChoice state={{ values, errors: { weekdays: "Pick at least one day.", maxDates: "Enter a whole number." } }} />);
  expect(screen.getByLabelText("How often")).toHaveValue("2");
  expect(screen.getByRole("group", { name: "On these days" })).toHaveAccessibleDescription("Pick at least one day.");
  expect(screen.getByLabelText("Number of dates")).toHaveValue(1);
  expect(screen.getByLabelText("Number of dates")).toHaveAccessibleDescription("Enter a whole number.");
});

it("starts from how a series repeats, which can't stop, and sends the same pattern back (MED-54)", () => {
  const pattern = { repeats: "monthly" as const, intervalWeeks: null, weekdays: [6], monthWeek: 5, startsOn: "2026-12-26", endsOn: null, maxDates: 1 };
  const { container } = render(<form><input type="hidden" name="date" value="2026-12-26" /><RepeatChoice initial={repeatValues(pattern)} /></form>);
  expect(screen.queryByRole("option", { name: "Doesn't repeat" })).not.toBeInTheDocument();
  expect(screen.getByText(/Booked ones stay/)).toBeInTheDocument();
  expect(parseLaterRepeat(new FormData(container.querySelector("form") as HTMLFormElement), "en")).toEqual({ ok: true, repeats: pattern });
});
