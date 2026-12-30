import { beforeEach, describe, expect, it, vi } from "vitest";

const store = { set: vi.fn(), delete: vi.fn() };
const redirect = vi.fn((path: string) => {
  throw new Error(`redirect:${path}`);
});
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { setCityAction } = await import("@/app/(app)/events/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

beforeEach(() => vi.clearAllMocks());

describe("setCityAction", () => {
  it("remembers the city for a year and keeps the search, but not the old city or place in the list", async () => {
    await expect(setCityAction(form({ city: "adama", search: "q=run&when=today&city=harar&after=x" }))).rejects.toThrow("redirect:/events?q=run&when=today");
    expect(store.set).toHaveBeenCalledWith("meda_city", "adama", expect.objectContaining({ path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true }));
    expect(redirect.mock.calls[0][0]).toBe("/events?q=run&when=today");
  });

  it("forgets it for all of Ethiopia, and for a city Meda doesn't know", async () => {
    await expect(setCityAction(form({ city: "" }))).rejects.toThrow("redirect:/events");
    await expect(setCityAction(form({ city: "london" }))).rejects.toThrow("redirect:/events");
    expect(store.set).not.toHaveBeenCalled();
    expect(store.delete).toHaveBeenCalledTimes(2);
  });

  it("only ever goes back to the event list, whatever the search says", async () => {
    await expect(setCityAction(form({ city: "", search: "https://example.com/?a=b" }))).rejects.toThrow();
    expect(redirect.mock.calls[0][0]).toMatch(/^\/events\?/);
  });
});
