// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { securityEvents } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

let test: Awaited<ReturnType<typeof createTestDb>>;
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "196.188.1.1" }) }));
const tasks = vi.hoisted((): (() => Promise<void>)[] => []);
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => void tasks.push(task) }));
vi.mock("@/lib/db/client", () => ({ getDb: () => test.db }));
const notifyOwner = vi.hoisted(() => vi.fn());
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/errors", () => ({ reportError, logger: { warn: vi.fn() } }));

const { checkLimit } = await import("@/lib/limits/service");
const { recordAccountEvent, recordRefusal } = await import("@/lib/security-log/service");
const { alertAfter } = await import("@/lib/security-log/rules");

/** Runs what waits until after the response. */
const afterResponse = () => Promise.all(tasks.splice(0).map((task) => task()));

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "a-secret-that-is-32-characters-long!");
  vi.stubEnv("APP_URL", "https://meda.example");
  vi.useFakeTimers({ now: new Date("2026-12-23T10:05:00Z"), toFake: ["Date"] });
  test = await createTestDb();
  await addPeople(test.db, "abebe");
});
afterAll(() => {
  vi.useRealTimers();
  return test.close();
});
beforeEach(async () => {
  tasks.length = 0;
  vi.clearAllMocks();
  notifyOwner.mockResolvedValue("sent");
  await test.db.delete(securityEvents);
});

describe("an attack on sign-in (MED-47)", () => {
  it("sends one alert, not hundreds, and stores no email or address", async () => {
    for (let tries = 0; tries < 200; tries += 1) await checkLimit("signIn", { email: "victim@example.com" });
    await afterResponse();
    expect(notifyOwner).toHaveBeenCalledOnce();
    const [notice] = notifyOwner.mock.calls[0];
    expect(notice.subject).toBe("Many refused tries: signing in");
    expect(notice).toMatchObject({ status: "look", action: { path: "/admin/security" } });
    const stored = await test.db.select().from(securityEvents);
    expect(stored.find(({ kind }) => kind === "refused")).toMatchObject({ limit: "signIn", userId: null, times: 190 });
    expect(JSON.stringify([stored, notice])).not.toMatch(/victim|196\.188/);
  });

  it("says nothing below the number that is worth an email", async () => {
    for (let tries = 1; tries < alertAfter("signIn"); tries += 1) recordRefusal("signIn");
    await afterResponse();
    expect(notifyOwner).not.toHaveBeenCalled();
    recordRefusal("signIn");
    await afterResponse();
    expect(notifyOwner).toHaveBeenCalledOnce();
  });

  it("counts refusals recorded together, so a burst on a public page is worth an email too", async () => {
    recordRefusal("browse", { times: 1 });
    recordRefusal("browse", { times: 64 });
    await afterResponse();
    expect(notifyOwner).toHaveBeenCalledOnce();
    expect((await test.db.select().from(securityEvents)).find(({ kind }) => kind === "refused")).toMatchObject({ limit: "browse", times: 65 });
  });

  it("tries again after an alert that didn't go out", async () => {
    notifyOwner.mockResolvedValueOnce("failed");
    for (let tries = 0; tries < alertAfter("secondStep"); tries += 1) recordRefusal("secondStep");
    for (const task of tasks.splice(0)) await task();
    recordRefusal("secondStep");
    await afterResponse();
    expect(notifyOwner).toHaveBeenCalledTimes(2);
  });
});

describe("recording", () => {
  it("names the account by id, found from the email when that is all there is", async () => {
    const { users } = await import("@/lib/db/schema");
    const [{ email }] = await test.db.select({ email: users.email }).from(users);
    recordAccountEvent("password", { email });
    recordAccountEvent("bank-added", { userId: "abebe" });
    await afterResponse();
    expect((await test.db.select().from(securityEvents)).map(({ kind, userId }) => [kind, userId]).sort()).toEqual([["bank-added", "abebe"], ["password", "abebe"]]);
  });

  it("reports a failure and never throws it", async () => {
    recordAccountEvent("password", { userId: "nobody-with-this-id" });
    await expect(afterResponse()).resolves.toBeDefined();
    expect(reportError).toHaveBeenCalledWith(expect.anything(), { operation: "security.record_event", userId: "nobody-with-this-id" });
  });
});
