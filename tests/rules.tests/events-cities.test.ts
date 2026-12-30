import { describe, expect, it } from "vitest";
import { CITIES, cityBounds, parseCity } from "@/lib/events/cities";
import { NO_FILTERS } from "@/lib/events/filters";
import { eventSearchHref } from "@/lib/events/links";

describe("cities", () => {
  it("knows only the cities on its list", () => {
    expect(parseCity("adama")).toBe("adama");
    expect(parseCity("london")).toBeNull();
    expect(parseCity(null)).toBeNull();
  });

  it("puts every centre inside its own area and no other city's", () => {
    for (const { id, latitude, longitude } of CITIES) {
      const around = CITIES.filter((city) => {
        const { south, north, west, east } = cityBounds(city.id);
        return latitude > south && latitude < north && longitude > west && longitude < east;
      });
      expect(around.map((city) => city.id)).toEqual([id]);
    }
  });
});

describe("eventSearchHref", () => {
  const filters = { ...NO_FILTERS, price: "free" as const, city: "harar" as const };

  it("carries the words, the filters and the city", () => {
    expect(eventSearchHref({ query: "run club", filters })).toBe("/events?q=run+club&price=free&city=harar");
    expect(eventSearchHref({ query: "", filters: NO_FILTERS })).toBe("/events");
  });

  it("leaves the words out on the map, which shows everything in view", () => {
    expect(eventSearchHref({ query: "run", filters, view: "map" })).toBe("/events?view=map&price=free&city=harar");
  });
});
