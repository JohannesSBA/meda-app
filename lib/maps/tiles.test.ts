import { describe, expect, it } from "vitest";
import { mapTiles } from "@/lib/maps/tiles";

describe("mapTiles", () => {
  it("uses OpenStreetMap's own tiles when nothing is set", () => {
    expect(mapTiles({})).toEqual({
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution: expect.stringContaining("OpenStreetMap</a> contributors"),
      maxZoom: 19,
    });
  });

  it("uses Geoapify with its required credit when a key is set", () => {
    const tiles = mapTiles({ NEXT_PUBLIC_GEOAPIFY_API_KEY: " abc 123 " });
    expect(tiles.url).toBe("https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=abc%20123");
    expect(tiles.attribution).toMatch(/^Powered by <a href="https:\/\/www.geoapify.com\/">Geoapify<\/a>/);
    expect(tiles.attribution).toContain("OpenMapTiles");
    expect(tiles.attribution).toContain("OpenStreetMap</a> contributors");
  });

  it("lets a custom tile server win over Geoapify", () => {
    expect(mapTiles({ NEXT_PUBLIC_GEOAPIFY_API_KEY: "abc", NEXT_PUBLIC_MAP_TILE_URL: "https://tiles.example/{z}/{x}/{y}.png", NEXT_PUBLIC_MAP_TILE_ATTRIBUTION: "Example" })).toEqual({
      url: "https://tiles.example/{z}/{x}/{y}.png",
      attribution: "Example",
      maxZoom: 19,
    });
    expect(mapTiles({ NEXT_PUBLIC_MAP_TILE_URL: "https://tiles.example/{z}/{x}/{y}.png" }).attribution).toContain("OpenStreetMap");
  });

  it("ignores blank values", () => {
    expect(mapTiles({ NEXT_PUBLIC_GEOAPIFY_API_KEY: "  ", NEXT_PUBLIC_MAP_TILE_URL: "" }).url).toContain("tile.openstreetmap.org");
  });
});
