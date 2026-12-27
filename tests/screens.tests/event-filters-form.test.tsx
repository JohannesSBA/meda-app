import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventFiltersForm } from "@/app/(app)/events/_components/event-filters-form";
import { NO_FILTERS } from "@/lib/events/filters";

describe("EventFiltersForm", () => {
  it("is a plain GET form on /events with every filter at any", () => {
    render(<EventFiltersForm filters={NO_FILTERS} query="" view="list" locale="en" />);
    const form = screen.getByRole("form", { name: "Filter events" });
    expect(form).toHaveAttribute("action", "/events");
    expect(form).toHaveAttribute("method", "get");
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "When" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Price" })).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: "Only with spots left" })).not.toBeChecked();
    expect(screen.getByRole("option", { name: "All running" })).toHaveValue("running");
    expect(screen.queryByRole("link", { name: "Clear filters" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show events" })).toBeInTheDocument();
  });

  it("shows the filters that are applied, keeps the search and view, and clears to them", () => {
    const { container } = render(
      <EventFiltersForm
        filters={{ kind: { kind: "Group run" }, when: { date: "2026-12-25" }, price: { maxEtb: 300 }, hasSpots: true }}
        query="bole"
        view="map"
        locale="en"
      />,
    );
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue("Group run");
    expect(screen.getByLabelText("Or pick a date")).toHaveValue("2026-12-25");
    // 300 isn't one of the offered steps, so it's added for a shared link.
    expect(screen.getByRole("combobox", { name: "Price" })).toHaveValue("300");
    expect(screen.getByRole("checkbox", { name: "Only with spots left" })).toBeChecked();
    expect(container.querySelector('input[type="hidden"][name="q"]')).toHaveValue("bole");
    expect(container.querySelector('input[type="hidden"][name="view"]')).toHaveValue("map");
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/events?q=bole&view=map");
  });

  it("speaks Amharic", () => {
    render(<EventFiltersForm filters={NO_FILTERS} query="" view="list" locale="am" />);
    expect(screen.getByRole("form", { name: "ዝግጅቶችን አጣራ" })).toBeInTheDocument();
  });
});
