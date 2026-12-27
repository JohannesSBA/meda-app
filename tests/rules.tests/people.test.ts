import { describe, expect, it } from "vitest";
import { isPersonId, parseHostedView } from "@/lib/people/rules";

describe("parseHostedView", () => {
  it("reads the two views and nothing else", () => {
    expect(parseHostedView("past")).toBe("past");
    expect(parseHostedView(["upcoming", "past"])).toBe("upcoming");
    expect(parseHostedView("cancelled")).toBeNull();
    expect(parseHostedView(undefined)).toBeNull();
  });
});

describe("isPersonId", () => {
  it("accepts provider ids and refuses what Postgres or a log shouldn't see", () => {
    expect(isPersonId("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab")).toBe(true);
    expect(isPersonId("seed-selam")).toBe(true);
    for (const bad of ["", "a b", "a\u0000b", "../x", "x".repeat(129)]) expect(isPersonId(bad), JSON.stringify(bad)).toBe(false);
  });
});
