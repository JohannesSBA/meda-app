import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Arrival } from "@/lib/tickets/arrivals";
import { doorState, forgetSaved, keepArrival, readLists, readTickets, saveList, saveTicket, tidyDoor, updateDoor } from "@/lib/tickets/door-store";
import { decideAtDoor, hashTicketCode, type SavedList, type SavedTicket, type UnsentArrival } from "@/lib/tickets/offline";
import { postArrivals, sendArrivals } from "@/lib/tickets/send-arrivals";

const NOW = Date.parse("2026-12-19T13:00:00Z");
const HOUR = 60 * 60 * 1000;
const fetchMock = vi.fn<(url: string, init: { body: string }) => Promise<Response>>();
/** Answers every arrival as let in. */
const accept = async (_url: string, { body }: { body: string }) =>
  Response.json({ answers: (JSON.parse(body) as { arrivals: Arrival[] }).arrivals.map(({ id }) => ({ id, ok: true, name: "Abebe", spots: 1, alreadyAt: null })) });
const sentTo = () => fetchMock.mock.calls.map(([url, { body }]) => [url, (JSON.parse(body) as { arrivals: Arrival[] }).arrivals.length]);

const unsent = (id: string, values: Partial<UnsentArrival> = {}): UnsentArrival => ({ id, eventId: "e", at: NOW - 60_000, endsAt: NOW + HOUR, ticket: { bookingId: id }, ...values });
const list = (values: Partial<SavedList> = {}): SavedList => ({
  owner: "host",
  locale: "en",
  eventId: "e",
  path: "/events/e/check-in",
  title: "Game",
  endsAt: NOW + HOUR,
  savedAt: NOW,
  guests: [{ bookingId: "a", name: "Abebe", spots: 1, hash: "h", checkedInAt: null }],
  ...values,
});
const ticket = (owner: string, bookingId = "t") => ({ owner, locale: "en", endsAt: NOW + HOUR, ticket: { bookingId } }) as SavedTicket;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  localStorage.clear();
  updateDoor({ canReach: true, trouble: null });
  fetchMock.mockReset().mockImplementation(accept);
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sending arrivals", () => {
  it("sends what was kept with how long ago it was, then forgets it and marks the saved list", async () => {
    saveList(list());
    keepArrival(unsent("a"));
    await sendArrivals();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ arrivals: [{ id: "a", ticket: { bookingId: "a" }, agoMs: 60_000, admitted: true }] });
    expect(doorState()).toMatchObject({ unsent: [], canReach: true, trouble: null });
    expect(readLists()[0].guests[0].checkedInAt).toBe("2026-12-19T12:59:00.000Z");
  });

  it("adds a guest who booked late to the saved list, so their ticket isn't let in again", async () => {
    const code = `T1.${"c".repeat(32)}.${"A".repeat(22)}`;
    saveList(list());
    keepArrival(unsent("late", { ticket: { code } }));
    await sendArrivals();
    const [{ guests }] = readLists();
    expect(guests).toHaveLength(2);
    expect(decideAtDoor({ code, hash: await hashTicketCode(code) }, { guests, letIn: [] })).toEqual({ kind: "already", name: "Abebe", at: "2026-12-19T12:59:00.000Z" });
  });

  it("sends many in turns, and each event's apart", async () => {
    for (let index = 0; index < 30; index++) keepArrival(unsent(`a${index}`));
    keepArrival(unsent("other", { eventId: "f", at: NOW }));
    await sendArrivals();
    expect(sentTo()).toEqual([["/api/check-in/e", 25], ["/api/check-in/e", 5], ["/api/check-in/f", 1]]);
    expect(doorState().unsent).toEqual([]);
  });

  it("asks nothing without arrivals, unless a check-in screen wants to know if the internet is back", async () => {
    updateDoor({ canReach: false });
    await sendArrivals();
    expect(fetchMock).not.toHaveBeenCalled();
    await sendArrivals("e");
    expect(sentTo()).toEqual([["/api/check-in/e", 0]]);
    expect(doorState().canReach).toBe(true);
  });

  it("sends once however many screens ask at the same time", async () => {
    keepArrival(unsent("a"));
    await Promise.all([sendArrivals(), sendArrivals("e")]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no internet", async () => Promise.reject(new TypeError("Failed to fetch"))],
    ["Meda being down", async () => new Response("", { status: 502 })],
    ["a network's own sign-in page", async () => new Response("<html>Welcome to the café</html>")],
    ["another service's JSON", async () => Response.json({ hello: true })],
  ])("keeps everything through %s", async (_what, answer) => {
    fetchMock.mockImplementation(answer);
    keepArrival(unsent("a"));
    await sendArrivals();
    expect(doorState()).toMatchObject({ unsent: [{ id: "a" }], canReach: false });
  });

  it("keeps everything while signed out, or on an account that doesn't run the event, and says why", async () => {
    keepArrival(unsent("a"));
    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 401 }));
    await sendArrivals();
    expect(doorState()).toMatchObject({ unsent: [{ id: "a" }], canReach: true, trouble: "signed-out" });
    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 404 }));
    await sendArrivals();
    expect(doorState()).toMatchObject({ unsent: [{ id: "a" }], trouble: "refused" });
    await sendArrivals();
    expect(doorState()).toMatchObject({ unsent: [], trouble: null });
  });

  it("passes on Meda's words for a refusal", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: "Too many tries." }, { status: 429 }));
    expect(await postArrivals("e", [])).toEqual({ kind: "refused", message: "Too many tries." });
  });
});

describe("what a phone keeps", () => {
  it("says when it can't", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(keepArrival(unsent("a"))).toBe(false);
    expect(saveList(list())).toBe(false);
  });

  it("drops the lists and tickets of whoever used it before, but not their unsent arrivals", () => {
    saveList(list());
    saveTicket(ticket("host"));
    keepArrival(unsent("a"));
    saveTicket(ticket("guest", "mine"));
    expect(readLists()).toEqual([]);
    expect(readTickets().map(({ owner }) => owner)).toEqual(["guest"]);
    expect(doorState().unsent).toHaveLength(1);
  });

  it("forgets lists and tickets on signing out, but not unsent arrivals", () => {
    saveList(list());
    saveTicket(ticket("host"));
    keepArrival(unsent("a"));
    forgetSaved();
    expect([...readLists(), ...readTickets()]).toEqual([]);
    expect(doorState().unsent).toHaveLength(1);
  });

  it("deletes everything once its event is over and sent, or a week later", () => {
    saveList(list({ eventId: "done" }));
    saveList(list({ eventId: "unsent" }));
    saveTicket(ticket("host"));
    keepArrival(unsent("a", { eventId: "unsent" }));
    tidyDoor(NOW + 8 * HOUR);
    expect(readLists().map(({ eventId }) => eventId)).toEqual(["unsent"]);
    expect(readTickets()).toEqual([]);
    tidyDoor(NOW + 8 * 24 * HOUR);
    expect(readLists()).toEqual([]);
    expect(doorState().unsent).toEqual([]);
  });

  it("skips something it can't read", () => {
    localStorage.setItem("meda.v1.list.broken", "{");
    expect(readLists()).toEqual([]);
  });
});
