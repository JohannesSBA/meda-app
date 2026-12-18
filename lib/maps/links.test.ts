import { describe, expect, it } from "vitest";
import { directionsUrl, embeddedMapUrl } from "@/lib/maps/links";

describe("map links", () => {
  it("embeds OpenStreetMap around the pin with a marker on it", () => {
    const url = new URL(embeddedMapUrl(8.9935, 38.7861));
    expect(url.origin + url.pathname).toBe("https://www.openstreetmap.org/export/embed.html");
    expect(url.searchParams.get("marker")).toBe("8.99350,38.78610");
    const [west, south, east, north] = url.searchParams.get("bbox")!.split(",").map(Number);
    expect(west).toBeLessThan(38.7861);
    expect(east).toBeGreaterThan(38.7861);
    expect(south).toBeLessThan(8.9935);
    expect(north).toBeGreaterThan(8.9935);
  });

  it("opens directions in Google Maps", () => {
    expect(directionsUrl(8.9935, 38.7861)).toBe("https://www.google.com/maps/search/?api=1&query=8.993500%2C38.786100");
  });
});
