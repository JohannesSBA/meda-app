// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const hostEvent = vi.fn();
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership: async () => null }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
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
  hostEvent.mockResolvedValue({ ok: true, eventId: "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab" });
});

describe("createEventAction", () => {
  it("publishes nothing after too many events in a day, and keeps what was typed", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await createEventAction(null, form())).toMatchObject({ formError: "Wait", values: { title: "Friday night 5-a-side" } });
    expect(refusedByLimit).toHaveBeenCalledWith("newEvent", { account: expect.any(String) }, { isPartner: false });
    expect(hostEvent).not.toHaveBeenCalled();
  });

  it("publishes nothing while an admin views Meda as the person, and keeps what was typed (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing");
    expect(await createEventAction(null, form())).toMatchObject({ formError: "Viewing", values: { title: "Friday night 5-a-side" } });
    expect(hostEvent).not.toHaveBeenCalled();
  });

  it("publishes the event as the signed-in host and opens its page", async () => {
    await expect(createEventAction(null, form())).rejects.toThrow("redirect:/events/3f2b8c1e-9d4a-4b6e-8f00-1234567890ab");
    expect(hostEvent).toHaveBeenCalledWith({
      host: { id: "host-1" },
      input: expect.objectContaining({ title: "Friday night 5-a-side", priceSantim: 15000, startsAt: new Date("2099-12-19T13:00:00Z") }),
      now: expect.any(Date),
      group: undefined,
      locale: "en",
    });
  });

  it("shows why a paid event can't go on sale next to the field to change", async () => {
    hostEvent.mockResolvedValue({ ok: false, reason: "cannot-sell", errors: { capacity: "New hosts can sell up to 50 spots at a time." } });
    const state = await createEventAction(null, form());
    expect(state).toMatchObject({ errors: { capacity: "New hosts can sell up to 50 spots at a time." }, values: expect.objectContaining({ priceEtb: "150" }) });
    expect(state?.formError).toBeUndefined();
  });

  it("schedules a game for the group in the form, and explains when the host can't", async () => {
    const groupId = "6b1d2c3e-4f50-4a61-8b72-93a4b5c6d7e8";
    const data = form();
    data.set("groupId", groupId);
    data.set("membersOnly", "yes");
    await expect(createEventAction(null, data)).rejects.toThrow("redirect:/events/");
    expect(hostEvent).toHaveBeenCalledWith(expect.objectContaining({ group: { id: groupId, membersOnly: true } }));

    hostEvent.mockResolvedValue({ ok: false, reason: "not-organizer" });
    const state = await createEventAction(null, data);
    expect(state?.formError).toBe("Only the group's organizers can schedule its events.");
  });

  it("returns the errors and stores nothing when the form is wrong", async () => {
    const state = await createEventAction(null, form({ title: "", capacity: "0" }));
    expect(state?.errors).toMatchObject({ title: expect.any(String), capacity: expect.any(String) });
    expect(state?.membersOnly).toBe(false);
    const groupGame = form({ title: "" });
    groupGame.set("membersOnly", "yes");
    expect((await createEventAction(null, groupGame))?.membersOnly).toBe(true);
    expect(hostEvent).not.toHaveBeenCalled();
  });

  it("sends signed-out people to sign in before reading the form", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(createEventAction(null, form())).rejects.toThrow("redirect:/auth/sign-in");
    expect(hostEvent).not.toHaveBeenCalled();
  });
});
