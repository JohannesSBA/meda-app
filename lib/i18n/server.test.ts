import { beforeEach, describe, expect, it, vi } from "vitest";

vi.unmock("@/lib/i18n/server");

const cookieValue = vi.fn<() => string | undefined>();
const acceptLanguage = vi.fn<() => string | null>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookieValue() === undefined ? undefined : { value: cookieValue() }) }),
  headers: async () => ({ get: () => acceptLanguage() }),
}));

const { getLocale, hasChosenLocale } = await import("@/lib/i18n/server");

beforeEach(() => {
  cookieValue.mockReturnValue(undefined);
  acceptLanguage.mockReturnValue(null);
});

describe("hasChosenLocale", () => {
  it("is true only for a language that was picked, not the browser's", async () => {
    acceptLanguage.mockReturnValue("am-ET");
    expect(await hasChosenLocale()).toBe(false);
    cookieValue.mockReturnValue("am");
    expect(await hasChosenLocale()).toBe(true);
  });
});

describe("getLocale", () => {
  it("uses the language the reader picked over their browser's", async () => {
    cookieValue.mockReturnValue("en");
    acceptLanguage.mockReturnValue("am-ET,am");
    expect(await getLocale()).toBe("en");
  });

  it("falls back to the browser's language when nothing was picked", async () => {
    acceptLanguage.mockReturnValue("am-ET,am;q=0.9");
    expect(await getLocale()).toBe("am");
  });

  it("ignores a cookie that names a language Meda doesn't speak", async () => {
    cookieValue.mockReturnValue("klingon");
    acceptLanguage.mockReturnValue("am");
    expect(await getLocale()).toBe("am");
  });

  it("is English when neither says anything", async () => {
    expect(await getLocale()).toBe("en");
  });
});
