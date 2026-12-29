import { describe, expect, it } from "vitest";
import { initialsFor } from "@/lib/initials";

describe("initialsFor", () => {
  it("uses the first and last names", () => {
    expect(initialsFor("Abebe Bikila", "abebe@example.com")).toBe("AB");
  });

  it("skips middle names and extra spaces", () => {
    expect(initialsFor("  tirunesh  gemechu   dibaba ", "t@example.com")).toBe("TD");
  });

  it("uses one letter for a single name", () => {
    expect(initialsFor("Derartu", "d@example.com")).toBe("D");
  });

  it("falls back to the email when there is no name", () => {
    expect(initialsFor("", "kenenisa@example.com")).toBe("K");
    expect(initialsFor(null, "kenenisa@example.com")).toBe("K");
  });

  it("works for Amharic names", () => {
    expect(initialsFor("አበበ ቢቂላ", "a@example.com")).toBe("አቢ");
  });

  it("refuses to make initials from nothing", () => {
    expect(() => initialsFor(" ", " ")).toThrow("needs a name or an email");
  });
});
