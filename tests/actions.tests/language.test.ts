import { beforeEach, describe, expect, it, vi } from "vitest";

const set = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { setLocaleAction } = await import("@/lib/i18n/actions");

function form(locale: string): FormData {
  const data = new FormData();
  data.set("locale", locale);
  return data;
}

beforeEach(() => {
  set.mockClear();
});

describe("setLocaleAction", () => {
  it("remembers the chosen language for a year, for the whole site", async () => {
    await setLocaleAction(form("am"));
    expect(set).toHaveBeenCalledWith(
      "meda_locale",
      "am",
      expect.objectContaining({ path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true }),
    );
  });

  it("ignores a language Meda doesn't speak", async () => {
    await setLocaleAction(form("fr"));
    await setLocaleAction(new FormData());
    expect(set).not.toHaveBeenCalled();
  });
});
