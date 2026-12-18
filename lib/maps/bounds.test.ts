import { describe, expect, it } from "vitest";
import { formatBounds, parseBounds } from "@/lib/maps/bounds";

describe("parseBounds", () => {
  it("reads south,west,north,east", () => {
    expect(parseBounds("8.9,38.6,9.1,38.9")).toEqual({ south: 8.9, west: 38.6, north: 9.1, east: 38.9 });
  });

  it("refuses malformed, inverted, out-of-range or too-wide areas", () => {
    for (const value of [null, "", "1,2,3", "a,b,c,d", "9.1,38.6,8.9,38.9", "8.9,38.9,9.1,38.6", "91,0,92,1", "0,0,20,1", "1e1,2,3,4"]) {
      expect(parseBounds(value), String(value)).toBeNull();
    }
  });

  it("round-trips through formatBounds", () => {
    const bounds = { south: 8.91234567, west: 38.6, north: 9.1, east: 38.9 };
    expect(formatBounds(bounds)).toBe("8.9123,38.6000,9.1000,38.9000");
    expect(parseBounds(formatBounds(bounds))).toEqual({ south: 8.9123, west: 38.6, north: 9.1, east: 38.9 });
  });
});
