import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventFiltersSheet } from "@/app/(app)/events/_components/event-filters-sheet";
import { NO_FILTERS } from "@/lib/events/filters";

const chosen = (group: string) => within(screen.getByRole("group", { name: group, hidden: true })).getAllByRole("radio", { hidden: true }).find((radio) => (radio as HTMLInputElement).checked);

describe("EventFiltersSheet", () => {
  it("is a plain GET form on /events with every filter at any, behind one button", () => {
    render(<EventFiltersSheet filters={NO_FILTERS} query="" view="list" locale="en" />);
    expect(screen.getByRole("button", { name: "Filter events" })).toHaveAttribute("popovertarget", "event-filters");
    const form = screen.getByRole("form", { name: "Filter events", hidden: true });
    expect(form).toHaveAttribute("action", "/events");
    expect(form).toHaveAttribute("method", "get");
    expect(chosen("When")).toHaveAttribute("value", "");
    expect(chosen("Price")).toHaveAttribute("value", "");
    expect(screen.getByRole("combobox", { name: "Type", hidden: true })).toHaveValue("");
    expect(screen.getByRole("option", { name: "All running", hidden: true })).toHaveValue("running");
    expect(screen.getByRole("checkbox", { name: "Only with spots left", hidden: true })).not.toBeChecked();
    expect(screen.queryByRole("link", { name: "Clear filters", hidden: true })).toBeNull();
    expect(screen.getByRole("button", { name: "Show events", hidden: true })).toBeInTheDocument();
  });

  it("shows the filters that are applied and how many, and clears them but not the city", () => {
    const { container } = render(
      <EventFiltersSheet
        filters={{ kind: { kind: "Group run" }, when: { date: "2026-12-25" }, price: { maxEtb: 300 }, hasSpots: true, city: "adama" }}
        query="bole"
        view="list"
        locale="en"
      />,
    );
    expect(screen.getByRole("button", { name: "Filter events, 4 on" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Type", hidden: true })).toHaveValue("Group run");
    expect(chosen("When")).toHaveAttribute("value", "date");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-25");
    // 300 isn't one of the offered steps, so it's added for a shared link.
    expect(chosen("Price")).toHaveAttribute("value", "300");
    expect(screen.getByRole("checkbox", { name: "Only with spots left", hidden: true })).toBeChecked();
    expect(container.querySelector('input[type="hidden"][name="q"]')).toHaveValue("bole");
    expect(container.querySelector('input[type="hidden"][name="city"]')).toHaveValue("adama");
    expect(screen.getByRole("link", { name: "Clear filters", hidden: true })).toHaveAttribute("href", "/events?q=bole&city=adama");
  });

  it("stays on the map", () => {
    const { container } = render(<EventFiltersSheet filters={{ ...NO_FILTERS, price: "free" }} query="" view="map" locale="am" />);
    expect(screen.getByRole("form", { name: "ዝግጅቶችን አጣራ", hidden: true })).toBeInTheDocument();
    expect(container.querySelector('input[type="hidden"][name="view"]')).toHaveValue("map");
  });
});
