// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const blocked = vi.fn();
const bookPitchFromForm = vi.fn();
const addEventFromForm = vi.fn();
const setup = { goOnFromStep: vi.fn(), leaveIfSetupIsOff: vi.fn() };
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs: blocked }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/organizations/setup-service", () => setup);
vi.mock("@/app/(partner)/partner/bookings/book-from-form", () => ({ bookPitchFromForm }));
vi.mock("@/app/(partner)/partner/events/new/add-from-form", () => ({ addEventFromForm, typedEvent: () => ({ values: {} }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));

const { addFirstEventAction, bookFirstPitchAction } = await import("@/app/(setup)/partner/setup/first-actions");

const EACH = [
  { run: () => bookFirstPitchAction(null, new FormData()), save: bookPitchFromForm },
  { run: () => addFirstEventAction(null, new FormData()), save: addEventFromForm },
];

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "owner" });
  blocked.mockResolvedValue(null);
});

it("finishes setting up on the day of the booking or event, as Addis Ababa counts it (MED-80)", async () => {
  for (const { run, save } of EACH) {
    save.mockResolvedValue({ eventId: "e1", startsAt: new Date("2026-12-24T22:00:00Z") });
    await expect(run()).rejects.toThrow("redirected to /partner?day=2026-12-25&setup=done");
    expect(save).toHaveBeenCalledWith("owner", expect.any(FormData));
    expect(setup.goOnFromStep).toHaveBeenLastCalledWith({ ownerId: "owner", step: "first", now: expect.any(Date) });
  }
});

it("stays on the step when the form is refused", async () => {
  for (const { run, save } of EACH) {
    save.mockResolvedValue({ error: "Check the marked fields." });
    expect(await run()).toEqual({ error: "Check the marked fields." });
  }
  expect(setup.goOnFromStep).not.toHaveBeenCalled();
});

it("saves nothing once the wizard is off, for an admin viewing as the owner or for a visitor", async () => {
  setup.leaveIfSetupIsOff.mockRejectedValue(new Error("redirected to /partner"));
  for (const { run } of EACH) await expect(run()).rejects.toThrow("redirected to /partner");
  blocked.mockResolvedValue("Viewing as someone.");
  expect(await EACH[0].run()).toMatchObject({ error: "Viewing as someone." });
  expect(await EACH[1].run()).toMatchObject({ formError: "Viewing as someone." });
  signedInUser.mockResolvedValue(null);
  for (const { run, save } of EACH) {
    await expect(run()).rejects.toThrow("redirected to /auth/sign-in");
    expect(save).not.toHaveBeenCalled();
  }
});
