import { describe, expect, it } from "vitest";
import { directionsUrl, embeddedMapUrl, placeMap } from "@/lib/maps/links";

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

  it("is OpenStreetMap's embed without a Geoapify key", () => {
    expect(placeMap(8.9935, 38.7861, "")).toEqual({ kind: "iframe", src: embeddedMapUrl(8.9935, 38.7861) });
  });

  it("is a Geoapify picture with a pin and its credit when there is a key", () => {
    const map = placeMap(8.9935, 38.7861, "abc");
    expect(map.kind).toBe("image");
    if (map.kind !== "image") return;
    const url = new URL(map.src);
    expect(url.origin + url.pathname).toBe("https://maps.geoapify.com/v1/staticmap");
    expect(url.searchParams.get("center")).toBe("lonlat:38.786100,8.993500");
    expect(url.searchParams.get("marker")).toBe("lonlat:38.786100,8.993500;color:#c2410c;size:large");
    expect(url.searchParams.get("apiKey")).toBe("abc");
    expect(map.credit).toContain("Geoapify");
    expect(map.credit).toContain("OpenStreetMap");
  });

  it("opens directions in Google Maps", () => {
    expect(directionsUrl(8.9935, 38.7861)).toBe("https://www.google.com/maps/search/?api=1&query=8.993500%2C38.786100");
  });
});
