// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const hostEvent = vi.fn();
const blocked = vi.fn();
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership: async () => ({ role: "manager" }) }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/events/service", () => ({ hostEvent }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addPartnerEventAction } = await import("@/app/(partner)/partner/events/new/actions");

function form(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  const values = { title: "Friday 5-a-side", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: "8.99", longitude: "38.78", date: "2099-12-19", time: "16:00", durationMinutes: "90", priceEtb: "0", capacity: "10", ...overrides };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "staff", name: "Sara" });
  blocked.mockResolvedValue(null);
});

describe("adding an event from the workspace", () => {
  it("adds nothing after too many events in a day, with a partner's higher number", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await addPartnerEventAction(null, form())).toMatchObject({ formError: "Wait", values: { title: "Friday 5-a-side" } });
    expect(refusedByLimit).toHaveBeenCalledWith("newEvent", { account: "staff" }, { isPartner: true });
    expect(hostEvent).not.toHaveBeenCalled();
  });

  it("adds it as the partner's and opens it there", async () => {
    hostEvent.mockResolvedValue({ ok: true, eventId: "e1" });
    await expect(addPartnerEventAction(null, form({ visibility: "link" }))).rejects.toThrow("redirected to /partner/events/e1");
    expect(hostEvent).toHaveBeenCalledWith(expect.objectContaining({ host: { id: "staff" }, asPartner: true, visibility: "link" }));
  });

  it("sends how it repeats, from the first day that fits (MED-53)", async () => {
    hostEvent.mockResolvedValue({ ok: true, eventId: "e1" });
    // December 19, 2099 is a Saturday.
    await expect(addPartnerEventAction(null, form({ repeats: "weekly", intervalWeeks: "2", weekdays: "2", ends: "after", maxDates: "4" }))).rejects.toThrow("redirected to /partner/events/e1");
    expect(hostEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ startsAt: new Date("2099-12-22T13:00:00Z") }),
        repeats: expect.objectContaining({ repeats: "weekly", intervalWeeks: 2, weekdays: [2], startsOn: "2099-12-19", maxDates: 4 }),
      }),
    );
    hostEvent.mockResolvedValue({ ok: false, reason: "feature-disabled" });
    expect(await addPartnerEventAction(null, form({ repeats: "monthly" }))).toMatchObject({ repeat: { values: { repeats: "monthly" } }, formError: expect.stringMatching(/turned off/) });
  });

  it.each([
    ["paused", /paused this account/],
    ["no-owner", /no owner right now/],
    ["not-partner", /no longer part of this account/],
  ])("keeps the form and explains %s", async (reason, message) => {
    hostEvent.mockResolvedValue({ ok: false, reason });
    expect(await addPartnerEventAction(null, form())).toMatchObject({ values: { title: "Friday 5-a-side" }, formError: expect.stringMatching(message) });
  });

  it("shows field errors, and stops an admin viewing as someone and a visitor", async () => {
    expect(await addPartnerEventAction(null, form({ title: "", visibility: "public" }))).toMatchObject({ errors: { title: expect.any(String) }, visibility: "public" });
    blocked.mockResolvedValue("Not while viewing as someone");
    expect(await addPartnerEventAction(null, form())).toMatchObject({ formError: "Not while viewing as someone" });
    signedInUser.mockResolvedValue(null);
    await expect(addPartnerEventAction(null, form())).rejects.toThrow("redirected to /auth/sign-in");
    expect(hostEvent).not.toHaveBeenCalled();
  });
});
