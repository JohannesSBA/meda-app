import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ViewToggle } from "@/app/(app)/events/_components/view-toggle";
import { parseEventView } from "@/lib/routes";

describe("ViewToggle", () => {
  it("links the grid (keeping the search) and the map, marking the current one", () => {
    render(<ViewToggle current="list" query="bole" />);
    expect(screen.getByRole("link", { name: "Grid" })).toHaveAttribute("href", "/events?q=bole");
    expect(screen.getByRole("link", { name: "Grid" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Map" })).toHaveAttribute("href", "/events?view=map");
    expect(screen.getByRole("link", { name: "Map" })).not.toHaveAttribute("aria-current");
  });

  it("carries the filters to both views, but the search only to the list", () => {
    render(<ViewToggle current="map" query="bole" filters={{ kind: { category: "running" }, when: "weekend", price: { maxEtb: 200 }, hasSpots: true }} />);
    expect(screen.getByRole("link", { name: "Grid" })).toHaveAttribute("href", "/events?q=bole&kind=running&when=weekend&price=200&spots=1");
    expect(screen.getByRole("link", { name: "Map" })).toHaveAttribute("href", "/events?view=map&kind=running&when=weekend&price=200&spots=1");
  });
});

describe("parseEventView", () => {
  it("is the map only for view=map", () => {
    expect(parseEventView("map")).toBe("map");
    expect(parseEventView(["map", "list"])).toBe("map");
    expect(parseEventView(undefined)).toBe("list");
    expect(parseEventView("satellite")).toBe("list");
  });
});
