import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryChips } from "@/app/(app)/events/_components/category-chips";
import { NO_FILTERS } from "@/lib/events/filters";

describe("CategoryChips", () => {
  it("links to each kind of event, keeping the rest of the search, and marks All", () => {
    render(<CategoryChips query="bole" filters={{ ...NO_FILTERS, when: "today", city: "adama" }} view="list" locale="en" />);
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Running" })).toHaveAttribute("href", "/events?q=bole&kind=running&when=today&city=adama");
  });

  it("marks the category of an exact type", () => {
    render(<CategoryChips query="" filters={{ ...NO_FILTERS, kind: { kind: "Yoga" } }} view="map" locale="en" />);
    expect(screen.getByRole("link", { name: "Fitness and wellness" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "All" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("href", "/events?view=map");
  });
});
