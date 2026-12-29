import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { DayGroups } from "@/app/(partner)/partner/_components/day-groups";

it("puts each day's rows under its own heading, with the year only when it isn't this one", () => {
  const items = [
    { id: "a", day: "2026-12-31" },
    { id: "b", day: "2026-12-31" },
    { id: "c", day: "2027-01-01" },
  ];
  render(<DayGroups items={items} dayOf={({ day }) => day} row={({ id }) => <li>{id}</li>} heading="h3" now={new Date("2026-12-28T12:00:00Z")} locale="en" />);
  expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Thursday, Dec 31", "Friday, Jan 1, 2027"]);
  expect(screen.getAllByRole("list").map((list) => within(list).getAllByRole("listitem").map((row) => row.textContent))).toEqual([["a", "b"], ["c"]]);
});
