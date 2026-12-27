import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

const cells = (...row: (string | number)[]) => toCsv([row]).slice(1).trimEnd();

describe("toCsv", () => {
  it("starts with a byte order mark, so Excel reads Amharic, and ends each row with a line break", () => {
    expect(toCsv([["ዝግጅት", "Spots"], ["ሩጫ", 10]])).toBe("\uFEFFዝግጅት,Spots\r\nሩጫ,10\r\n");
  });

  it("quotes cells with commas, quotes and line breaks", () => {
    expect(cells("Bole, near pitch", 'The "cup"', "One\nTwo", "Plain")).toBe('"Bole, near pitch","The ""cup""","One\nTwo",Plain');
  });

  it.each(["=1+1", "+251911", "-2", "@SUM(A1)", "  =1+1", "\t=1+1", "\n=1+1", "\uFF1D1+1"])("keeps %j from running as a formula", (typed) => {
    expect(cells(typed).replace(/^"/, "")).toMatch(/^'/);
  });

  it("leaves numbers and ordinary words alone", () => {
    expect(cells(-2, 1.5, "5-a-side", "a=b")).toBe("-2,1.5,5-a-side,a=b");
  });
});
