// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { guestAtDoor } from "@/tests/support/test-arrival";

const signedInUser = vi.fn();
const checkInGuest = vi.fn();
const blockedWhileViewingAs = vi.fn<() => Promise<string | null>>();
const refusedByLimit = vi.fn<(...asked: unknown[]) => Promise<string | null>>();
vi.mock("@/lib/app-url", () => ({ readAppUrl: () => "https://meda.test" }));
vi.mock("@/lib/limits/service", () => ({ refusedByLimit }));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser }));
vi.mock("@/lib/tickets/service", () => ({ checkInGuest }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { POST } = await import("@/app/api/check-in/[eventId]/route");

const bookingId = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";
const send = (body: unknown, origin = "https://meda.test") =>
  POST(new Request("https://meda.test/api/check-in/e", { method: "POST", headers: { origin }, body: typeof body === "string" ? body : JSON.stringify(body) }), { params: Promise.resolve({ eventId: "e" }) });

beforeEach(() => {
  vi.resetAllMocks();
  signedInUser.mockResolvedValue({ id: "host" });
  blockedWhileViewingAs.mockResolvedValue(null);
  refusedByLimit.mockResolvedValue(null);
});

describe("POST /api/check-in/[eventId]", () => {
  it("answers each arrival, in order", async () => {
    const arrivals = [guestAtDoor({ bookingId }), guestAtDoor({ code: "nope" }, { admitted: true })];
    checkInGuest.mockResolvedValueOnce({ ok: true, name: "Abebe", spots: 2, alreadyAt: new Date("2026-12-19T13:00:00Z") }).mockResolvedValueOnce({ ok: false, reason: "bad-code" });
    const response = await send({ arrivals });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      answers: [
        { id: arrivals[0].id, ok: true, name: "Abebe", spots: 2, alreadyAt: "2026-12-19T13:00:00.000Z" },
        { id: arrivals[1].id, ok: false, reason: "bad-code" },
      ],
    });
    expect(checkInGuest).toHaveBeenCalledWith({ hostId: "host", eventId: "e", arrival: arrivals[0], now: expect.any(Date) });
    expect(refusedByLimit).toHaveBeenCalledWith("checkIn", { account: "host" });
  });

  it("answers an empty list, which is how a phone sees that Meda is back", async () => {
    expect(await (await send({ arrivals: [] })).json()).toEqual({ answers: [] });
  });

  it("refuses other sites, visitors, an admin viewing as the host, too many tries and nonsense", async () => {
    const arrivals = [guestAtDoor({ bookingId })];
    expect((await send({ arrivals }, "https://evil.test")).status).toBe(403);
    signedInUser.mockResolvedValueOnce(null);
    expect((await send({ arrivals })).status).toBe(401);
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing");
    const viewing = await send({ arrivals });
    expect([viewing.status, await viewing.json()]).toEqual([403, { error: "Viewing" }]);
    refusedByLimit.mockResolvedValueOnce("Wait");
    const limited = await send({ arrivals });
    expect([limited.status, await limited.json()]).toEqual([429, { error: "Wait" }]);
    for (const body of ["{", { arrivals: [{}] }, "x".repeat(20_000)]) expect((await send(body)).status).toBe(400);
    expect(checkInGuest).not.toHaveBeenCalled();
  });

  it("doesn't report a phone that lost its internet halfway as an error", async () => {
    const body = new ReadableStream({ start: (stream) => stream.error(new Error("aborted")) });
    const request = new Request("https://meda.test/api/check-in/e", { method: "POST", headers: { origin: "https://meda.test" }, body, duplex: "half" } as RequestInit);
    expect((await POST(request, { params: Promise.resolve({ eventId: "e" }) })).status).toBe(400);
  });

  it("answers someone who doesn't run the event as if it didn't exist", async () => {
    checkInGuest.mockResolvedValue({ ok: false, reason: "not-host" });
    expect((await send({ arrivals: [guestAtDoor({ bookingId })] })).status).toBe(404);
  });
});
