import { describe, expect, it } from "vitest";
import { escapeLike, MAX_SEARCH_LENGTH, parseSearchQuery, searchWords } from "@/lib/events/search";

describe("parseSearchQuery", () => {
  it("trims and collapses spaces", () => {
    expect(parseSearchQuery("  5-a-side   Bole ")).toBe("5-a-side Bole");
    expect(parseSearchQuery(["Kazanchis", "other"])).toBe("Kazanchis");
    expect(parseSearchQuery(undefined)).toBe("");
  });

  it("cuts very long text", () => {
    expect(parseSearchQuery("a".repeat(500))).toHaveLength(MAX_SEARCH_LENGTH);
  });
});

describe("searchWords", () => {
  it("lower-cases, removes repeats and keeps at most eight words", () => {
    expect(searchWords("Bole bole Futsal")).toEqual(["bole", "futsal"]);
    expect(searchWords("a b c d e f g h i j")).toHaveLength(8);
    expect(searchWords("")).toEqual([]);
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards and the escape character", () => {
    expect(escapeLike("100%_\\")).toBe("100\\%\\_\\\\");
  });
});
