import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOCALE_NAMES, LOCALE_SHORT_NAMES } from "@/lib/i18n/locales";

type FontSource = { output: string; unicode_range: string | null };

const { fonts } = JSON.parse(readFileSync("app/fonts/sources.json", "utf8")) as { fonts: FontSource[] };

/** "U+12A0,U+1200-137F" as the code points it holds. */
function codePoints(range: string): Set<number> {
  return new Set(
    range.split(",").flatMap((part) => {
      const [first, last = first] = part.trim().replace("U+", "").split("-").map((hex) => parseInt(hex, 16));
      return Array.from({ length: last - first + 1 }, (_, index) => first + index);
    }),
  );
}

describe("the small font of the languages' names", () => {
  it("has every Ethiopic letter of the names, so English pages don't fetch the whole Amharic font", () => {
    const range = fonts.find(({ output }) => output === "language-names.woff2")?.unicode_range;
    const names = [...Object.values(LOCALE_NAMES), ...Object.values(LOCALE_SHORT_NAMES)].join("");
    const ethiopic = [...names].filter((letter) => /\p{Script=Ethiopic}/u.test(letter));

    expect(ethiopic.length).toBeGreaterThan(0);
    const covered = codePoints(range ?? "");
    expect(ethiopic.filter((letter) => !covered.has(letter.codePointAt(0) ?? 0))).toEqual([]);
  });
});
