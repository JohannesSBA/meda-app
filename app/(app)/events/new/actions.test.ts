// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const hostEvent = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/events/service", () => ({ hostEvent }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { createEventAction } = await import("@/app/(app)/events/new/actions");

function form(overrides: Record<string, string> = {}): FormData {
  const values: Record<string, string> = {
    title: "Friday night 5-a-side",
    kind: "5-a-side",
    venue: "Bole community pitch",
    area: "Bole",
    latitude: "8.9935",
    longitude: "38.7861",
    date: "2099-12-19",
    time: "16:00",
    durationMinutes: "90",
    priceEtb: "150",
    capacity: "10",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "host-1", name: "Abebe Bikila", email: "abebe@example.com" });
  hostEvent.mockResolvedValue("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab");
});

describe("createEventAction", () => {
  it("publishes the event as the signed-in host and opens its page", async () => {
    await expect(createEventAction(null, form())).rejects.toThrow("redirect:/events/3f2b8c1e-9d4a-4b6e-8f00-1234567890ab");
    expect(hostEvent).toHaveBeenCalledWith({
      host: { id: "host-1", name: "Abebe Bikila" },
      input: expect.objectContaining({ title: "Friday night 5-a-side", priceSantim: 15000, startsAt: new Date("2099-12-19T13:00:00Z") }),
      now: expect.any(Date),
    });
  });

  it("returns the errors and stores nothing when the form is wrong", async () => {
    const state = await createEventAction(null, form({ title: "", capacity: "0" }));
    expect(state?.errors).toMatchObject({ title: expect.any(String), capacity: expect.any(String) });
    expect(hostEvent).not.toHaveBeenCalled();
  });

  it("sends signed-out people to sign in before reading the form", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(createEventAction(null, form())).rejects.toThrow("redirect:/auth/sign-in");
    expect(hostEvent).not.toHaveBeenCalled();
  });
});
