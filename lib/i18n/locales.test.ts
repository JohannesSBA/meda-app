import { describe, expect, it } from "vitest";
import { isLocale, localeFromAcceptLanguage } from "@/lib/i18n/locales";

describe("isLocale", () => {
  it("accepts the languages Meda speaks and nothing else", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("am")).toBe(true);
    expect(isLocale("om")).toBe(false);
    expect(isLocale("AM")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});

describe("localeFromAcceptLanguage", () => {
  it("defaults to English with no header or no language Meda speaks", () => {
    expect(localeFromAcceptLanguage(null)).toBe("en");
    expect(localeFromAcceptLanguage("")).toBe("en");
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9,om;q=0.8")).toBe("en");
  });

  it("picks Amharic for a browser set to it, with or without a region", () => {
    expect(localeFromAcceptLanguage("am-ET,am;q=0.9,en;q=0.8")).toBe("am");
    expect(localeFromAcceptLanguage("am")).toBe("am");
  });

  it("goes by weight, not by order", () => {
    expect(localeFromAcceptLanguage("en;q=0.5,am;q=0.9")).toBe("am");
    expect(localeFromAcceptLanguage("fr,en-US;q=0.9,am;q=0.4")).toBe("en");
  });

  it("ignores languages the reader refused and weights that aren't numbers", () => {
    expect(localeFromAcceptLanguage("am;q=0,en;q=0.2")).toBe("en");
    expect(localeFromAcceptLanguage("am;q=abc")).toBe("en");
  });
});
