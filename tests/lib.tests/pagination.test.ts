import { describe, expect, it } from "vitest";
import { pageWindow, parsePage, toPage } from "@/lib/pagination";

describe("parsePage", () => {
  it("reads a whole page number", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["2", "9"])).toBe(2);
  });

  it("falls back to page 1 for anything else", () => {
    for (const value of [undefined, "", "0", "-2", "1.5", "abc", "99999999"]) {
      expect(parsePage(value)).toBe(1);
    }
  });
});

describe("pageWindow", () => {
  it("asks for one row more than a page, starting after earlier pages", () => {
    expect(pageWindow(1, 20)).toEqual({ limit: 21, offset: 0 });
    expect(pageWindow(3, 20)).toEqual({ limit: 21, offset: 40 });
  });

  it("refuses a page below 1", () => {
    expect(() => pageWindow(0)).toThrow(RangeError);
  });
});

describe("toPage", () => {
  it("drops the look-ahead row and says another page follows", () => {
    expect(toPage([1, 2, 3], 1, 2)).toEqual({ items: [1, 2], page: 1, hasNextPage: true });
  });

  it("says no page follows when the look-ahead row is missing", () => {
    expect(toPage([1, 2], 4, 2)).toEqual({ items: [1, 2], page: 4, hasNextPage: false });
  });
});
