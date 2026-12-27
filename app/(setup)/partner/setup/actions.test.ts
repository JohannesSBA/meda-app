// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SetupStep } from "@/lib/organizations/setup-rules";

const signedInUser = vi.fn();
const blocked = vi.fn();
const service = { answerOffers: vi.fn(), finishSetupLater: vi.fn(), goOnFromStep: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/setup-service", () => service);
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { leaveSetupStepAction, putOffSetupAction, saveOffersAction } = await import("@/app/(setup)/partner/setup/actions");

function answer(offers?: string): FormData {
  const data = new FormData();
  if (offers) data.set("offers", offers);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
});

describe("the setup wizard's actions (MED-76)", () => {
  it("saves what the partner does and goes to the next step", async () => {
    service.answerOffers.mockResolvedValue({ ok: true, next: "place" });
    await expect(saveOffersAction(null, answer("events"))).rejects.toThrow(/redirected to \/partner\/setup\/place$/);
    expect(service.answerOffers).toHaveBeenCalledWith({ ownerId: "owner", offers: "events", now: expect.any(Date) });
  });

  it("asks for an answer when none, or none of ours, was given", async () => {
    for (const offers of [undefined, "parking"]) expect(await saveOffersAction(null, answer(offers))).toEqual({ error: "Choose what you do, or skip this for now.", field: "offers" });
    expect(service.answerOffers).not.toHaveBeenCalled();
  });

  it("goes on from a step, and to the calendar, which says it's done, after the last one", async () => {
    service.goOnFromStep.mockResolvedValueOnce({ ok: true, next: "first" }).mockResolvedValueOnce({ ok: true, next: "done" }).mockResolvedValueOnce({ ok: true, next: null });
    await expect(leaveSetupStepAction("team")).rejects.toThrow(/\/partner\/setup\/first$/);
    await expect(leaveSetupStepAction("first")).rejects.toThrow(/redirected to \/partner\?setup=done$/);
    // A step they came back to after setting up.
    await expect(leaveSetupStepAction("place")).rejects.toThrow(/redirected to \/partner$/);
    await expect(leaveSetupStepAction("bank" as SetupStep)).rejects.toThrow(/redirected to \/partner\/setup$/);
    expect(service.goOnFromStep).toHaveBeenCalledTimes(3);
  });

  it("goes to the calendar when put off, and when the wizard was turned off meanwhile", async () => {
    service.finishSetupLater.mockResolvedValueOnce({ ok: true, next: null }).mockResolvedValueOnce({ ok: false, reason: "feature-disabled" });
    await expect(putOffSetupAction()).rejects.toThrow(/redirected to \/partner$/);
    await expect(putOffSetupAction()).rejects.toThrow(/redirected to \/partner$/);
  });

  it("changes nothing for a visitor or an admin viewing as the owner", async () => {
    const each = [() => saveOffersAction(null, answer("both")), () => leaveSetupStepAction("team"), () => putOffSetupAction()];
    blocked.mockResolvedValue("You're viewing Meda as someone else.");
    for (const run of each) expect(await run()).toEqual({ error: "You're viewing Meda as someone else." });
    signedInUser.mockResolvedValue(null);
    for (const run of each) await expect(run()).rejects.toThrow("redirected to /auth/sign-in");
    for (const change of Object.values(service)) expect(change).not.toHaveBeenCalled();
  });
});
