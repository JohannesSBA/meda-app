// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const saveEventEdit = vi.fn();
const messageGuests = vi.fn();
const cancelEvent = vi.fn();
const saveLaterDatesEdit = vi.fn();
const cancelLaterEvents = vi.fn();
const refresh = vi.fn();
const blockedWhileViewingAs = vi.fn(async (): Promise<string | null> => null);
/** Set to what a person reads once they reached a limit (MED-40). */
const refusedByLimit = vi.hoisted(() => vi.fn<(...asked: unknown[]) => Promise<string | null>>(async () => null));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership: async () => null }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/events/service", () => ({ saveEventEdit, messageGuests, cancelEvent, saveLaterDatesEdit, cancelLaterEvents }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { cancelEventAction, editEventAction, messageGuestsAction } = await import("@/app/(app)/events/[eventId]/manage/actions");
const idle = { tone: "idle" as const, message: null };

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const event = {
  title: "Friday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: "8.9935",
  longitude: "38.7861",
  date: "2030-12-19",
  time: "16:00",
  durationMinutes: "90",
  priceEtb: "150",
  capacity: "10",
};

beforeEach(() => {
  vi.clearAllMocks();
  blockedWhileViewingAs.mockResolvedValue(null);
  signedInUser.mockResolvedValue({ id: "host", name: "Abebe", email: "a@example.com" });
});

describe("editEventAction", () => {
  it("messages nobody after too many messages about one event", async () => {
    refusedByLimit.mockResolvedValueOnce("Wait");
    expect(await messageGuestsAction("e1", idle, form({ note: "Bring water" }))).toEqual({ tone: "error", message: "Wait" });
    expect(refusedByLimit).toHaveBeenCalledWith("messageGuests", { accountEvent: "host:e1" }, { isPartner: false });
    expect(messageGuests).not.toHaveBeenCalled();
  });

  it("saves a valid edit for the signed-in host and refreshes the page", async () => {
    saveEventEdit.mockResolvedValue({ ok: true, notifiedGuestIds: [] });
    expect(await editEventAction("e1", null, form({ ...event, visibility: "link" }))).toBeNull();
    expect(saveEventEdit).toHaveBeenCalledWith({ eventId: "e1", hostId: "host", input: expect.objectContaining({ venue: "Bole community pitch" }), visibility: "link", now: expect.any(Date), locale: "en" });
    expect(refresh).toHaveBeenCalled();
  });

  it("shows field errors without saving when the form is invalid", async () => {
    const result = await editEventAction("e1", null, form({ ...event, title: "" }));
    expect(result?.errors.title).toBeTruthy();
    expect(saveEventEdit).not.toHaveBeenCalled();
  });

  it("shows the rule's field errors and refusals, keeping what was typed", async () => {
    saveEventEdit.mockResolvedValue({ ok: false, errors: { capacity: "At least 4" } });
    expect(await editEventAction("e1", null, form(event))).toMatchObject({ errors: { capacity: "At least 4" }, values: { venue: "Bole community pitch" } });
    saveEventEdit.mockResolvedValue({ ok: false, reason: "started" });
    expect(await editEventAction("e1", null, form(event))).toMatchObject({ formError: "This event has started, so it can't change any more." });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("sends signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(editEventAction("e1", null, form(event))).rejects.toThrow("redirect:/auth/sign-in");
  });
});

describe("later dates of a series (MED-54)", () => {
  const later = { ...event, scope: "later" };
  const weekly = { ...later, repeats: "weekly", intervalWeeks: "2", weekdays: "4", ends: "after", maxDates: "1" };

  it("changes them together, then shows the series: the old one while dates are left over", async () => {
    saveLaterDatesEdit.mockResolvedValue({ ok: true, seriesId: "new", leftOverIn: null });
    await expect(editEventAction("e1", null, form(weekly))).rejects.toThrow("redirect:/partner/events?series=new");
    expect(saveLaterDatesEdit).toHaveBeenCalledWith(expect.objectContaining({ eventId: "e1", hostId: "host", repeats: expect.objectContaining({ repeats: "weekly", intervalWeeks: 2, weekdays: [4], maxDates: 1 }) }));
    saveLaterDatesEdit.mockResolvedValue({ ok: true, seriesId: "new", leftOverIn: "old" });
    await expect(editEventAction("e1", null, form(later))).rejects.toThrow("redirect:/partner/events?series=old");
    expect(saveLaterDatesEdit).toHaveBeenLastCalledWith(expect.objectContaining({ repeats: undefined }));
    expect(saveEventEdit).not.toHaveBeenCalled();
  });

  it("explains what went wrong and keeps the days picked", async () => {
    expect(await editEventAction("e1", null, form({ ...weekly, weekdays: "" }))).toMatchObject({ errors: {}, repeat: { errors: { weekdays: "Pick at least one day." } } });
    expect(await editEventAction("e1", null, form({ ...weekly, title: "" }))).toMatchObject({ errors: { title: expect.any(String) }, repeat: { values: { repeats: "weekly", intervalWeeks: 2, weekdays: [4], ends: "after", maxDates: "1" }, errors: {} } });
    expect(await editEventAction("e1", null, form({ ...weekly, title: "", weekdays: "" }))).toMatchObject({ errors: { title: expect.any(String) }, repeat: { errors: { weekdays: expect.any(String) } } });
    expect(saveLaterDatesEdit).not.toHaveBeenCalled();
    const repeat = { values: expect.objectContaining({ weekdays: [4] }) };
    saveLaterDatesEdit.mockResolvedValue({ ok: false, reason: "no-dates" });
    expect(await editEventAction("e1", null, form(weekly))).toMatchObject({ repeat: { ...repeat, errors: { endsOn: expect.stringMatching(/^No date fits/) } } });
    saveLaterDatesEdit.mockResolvedValue({ ok: false, reason: "paused" });
    expect(await editEventAction("e1", null, form(weekly))).toMatchObject({ repeat, formError: expect.stringMatching(/paused this account/) });
    saveLaterDatesEdit.mockResolvedValue({ ok: false, errors: { priceEtb: "On Jan 5: no" } });
    expect(await editEventAction("e1", null, form(weekly))).toMatchObject({ repeat, errors: { priceEtb: "On Jan 5: no" } });
  });

  it("cancels them once confirmed", async () => {
    expect((await cancelEventAction("e1", idle, form({ scope: "later" }))).tone).toBe("error");
    expect(cancelLaterEvents).not.toHaveBeenCalled();
    cancelLaterEvents.mockResolvedValue({ ok: false, reason: "left-over" });
    expect(await cancelEventAction("e1", idle, form({ scope: "later", confirm: "yes" }))).toEqual({ tone: "error", message: expect.stringMatching(/no longer follows its series/) });
    cancelLaterEvents.mockResolvedValue({ ok: true });
    expect((await cancelEventAction("e1", idle, form({ scope: "later", confirm: "yes" }))).tone).toBe("ok");
    expect(cancelEvent).not.toHaveBeenCalled();
  });
});

describe("messageGuestsAction", () => {
  it("sends the note and says how many people got it", async () => {
    messageGuests.mockResolvedValue({ ok: true, sent: 3 });
    expect(await messageGuestsAction("e1", idle, form({ note: "Bring water" }))).toEqual({ tone: "ok", message: "Sent to 3 people." });
    expect(messageGuests).toHaveBeenCalledWith({ eventId: "e1", hostId: "host", note: "Bring water", now: expect.any(Date) });
  });

  it("explains an empty or too long note, and refuses non-hosts", async () => {
    messageGuests.mockResolvedValue({ ok: false, reason: "empty" });
    expect(await messageGuestsAction("e1", idle, form({ note: "" }))).toEqual({ tone: "error", message: "Write a message of up to 500 characters.", field: "note" });
    expect(await messageGuestsAction("e1", idle, form({ note: "   " }))).toMatchObject({ field: "note" });
    messageGuests.mockResolvedValue({ ok: false, reason: "not-host" });
    expect((await messageGuestsAction("e1", idle, form({ note: "Hi" }))).tone).toBe("error");
  });

  it("sends signed-out people to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(messageGuestsAction("e1", idle, form({ note: "Hi" }))).rejects.toThrow("redirect:/auth/sign-in");
  });
});

describe("while an admin views Meda as the host", () => {
  const blocked = "That's off while a Meda admin is viewing Meda as this person.";
  beforeEach(() => {
    signedInUser.mockResolvedValue({ id: "host-1", name: "Host", email: "host@example.com" });
    blockedWhileViewingAs.mockResolvedValue(blocked);
  });

  it("refuses to cancel the event, so no refunds are owed", async () => {
    expect(await cancelEventAction("e1", idle, form({ confirm: "yes" }))).toEqual({ tone: "error", message: blocked });
    expect(cancelEvent).not.toHaveBeenCalled();
  });

  it("refuses to message guests or change the event", async () => {
    expect(await messageGuestsAction("e1", idle, form({ note: "Moved to 5pm" }))).toEqual({ tone: "error", message: blocked });
    expect(messageGuests).not.toHaveBeenCalled();
    expect(await editEventAction("e1", null, form(event))).toMatchObject({ formError: blocked });
    expect(saveEventEdit).not.toHaveBeenCalled();
  });
});

describe("cancelEventAction", () => {
  it("refuses without the confirmation box, and cancels nothing", async () => {
    expect(await cancelEventAction("e1", idle, form({}))).toEqual({ tone: "error", message: "Tick the box to show you mean it. Nothing was cancelled.", field: "confirm" });
    expect(cancelEvent).not.toHaveBeenCalled();
  });

  it("cancels when confirmed, then refreshes", async () => {
    cancelEvent.mockResolvedValue({ ok: true, cancelledGuestIds: ["g"], refundDue: [] });
    expect(await cancelEventAction("e1", idle, form({ confirm: "yes" }))).toEqual({ tone: "ok", message: "This event is cancelled. Guests have been told." });
    expect(cancelEvent).toHaveBeenCalledWith({ eventId: "e1", hostId: "host", now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a refusal from the rules", async () => {
    cancelEvent.mockResolvedValue({ ok: false, reason: "started" });
    expect(await cancelEventAction("e1", idle, form({ confirm: "yes" }))).toEqual({ tone: "error", message: "This event has started, so it can't change any more." });
  });
});
