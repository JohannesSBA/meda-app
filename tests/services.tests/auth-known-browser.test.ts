// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { accounts, limitCounts } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

/** Each browser's cookies; `browser` is the one asking now. */
const world = vi.hoisted(() => ({ jar: new Map<string, string>(), address: "196.188.1.1" }));
let test: Awaited<ReturnType<typeof createTestDb>>;
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": world.address }),
  cookies: async () => ({
    get: (name: string) => (world.jar.has(name) ? { value: world.jar.get(name) } : undefined),
    set: (name: string, value: string) => void world.jar.set(name, value),
  }),
}));
vi.mock("@/lib/db/client", () => ({ getDb: () => test.db }));
vi.mock("@/lib/auth/config", () => ({ readAuthConfig: () => ({ secret: "secret" }) }));
const security = vi.hoisted(() => ({ recordAccountEvent: vi.fn(), recordRefusal: vi.fn() }));
vi.mock("@/lib/security-log/service", () => security);
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));

const { countSignedOutTry, KNOWN_BROWSER_COOKIE, rememberBrowser } = await import("@/lib/auth/known-browser");

const OWNER = "owner@example.com";
const setPassword = (userId: string, password: string) => test.db.update(accounts).set({ password }).where(eq(accounts.userId, userId));

/** Acts as a browser at an address with these cookies. */
function as(jar: Map<string, string>, address = "196.188.1.1") {
  world.jar = jar;
  world.address = address;
}
async function tries(kind: "signIn" | "sendCode" | "useCode", times: number, email = OWNER): Promise<number> {
  let allowed = 0;
  for (let index = 0; index < times; index += 1) if ((await countSignedOutTry(kind, email)).ok) allowed += 1;
  return allowed;
}

beforeAll(async () => {
  test = await createTestDb();
  await addPeople(test.db, "owner", "other");
  await test.db.insert(accounts).values(["owner", "other"].map((id) => ({ id: `account-${id}`, userId: id, providerId: "credential", accountId: id, password: `hash-${id}` })));
});
afterAll(() => test.close());
beforeEach(async () => {
  await test.db.delete(limitCounts);
  await setPassword("owner", "hash-owner");
});

describe("a browser the owner signed in from before", () => {
  it.each([["signIn", 10], ["sendCode", 5], ["useCode", 15]] as const)("still has its own %s tries after a stranger used up the email's", async (kind, most) => {
    const known = new Map<string, string>();
    as(known);
    await rememberBrowser(OWNER);

    as(new Map(), "10.0.0.9");
    expect(await tries(kind, most + 1)).toBe(most);
    // A new browser of the owner's has to wait too.
    as(new Map());
    expect(await tries(kind, 1)).toBe(0);

    as(known);
    expect(await tries(kind, most + 1)).toBe(most);
  });

  it("is known for that account only, until its password changes, and can't be made up", async () => {
    const known = new Map<string, string>();
    as(known);
    await rememberBrowser(OWNER);
    const cookie = known.get(KNOWN_BROWSER_COOKIE)!;
    expect(cookie).not.toMatch(/owner/);

    as(new Map());
    await tries("signIn", 10);
    await tries("signIn", 10, "other@example.com");
    as(known);
    expect((await countSignedOutTry("signIn", " Owner@Example.com ")).ok).toBe(true);
    expect((await countSignedOutTry("signIn", "other@example.com")).ok).toBe(false);
    as(new Map([[KNOWN_BROWSER_COOKIE, `made-up.${cookie.split(".")[1]}`]]));
    expect((await countSignedOutTry("signIn", OWNER)).ok).toBe(false);

    await setPassword("owner", "hash-new");
    as(known);
    expect((await countSignedOutTry("signIn", OWNER)).ok).toBe(false);
  });
});

it("records a new browser once, and whose tries ran out (MED-47)", async () => {
  as(new Map());
  security.recordAccountEvent.mockClear();
  await rememberBrowser(OWNER);
  await rememberBrowser(OWNER);
  expect(security.recordAccountEvent).toHaveBeenCalledExactlyOnceWith("new-device", { email: OWNER });
  security.recordRefusal.mockClear();
  await tries("signIn", 11);
  expect(security.recordRefusal).toHaveBeenCalledExactlyOnceWith("signInKnownBrowser", { email: OWNER });
});

it("doesn't use up tries for a right password", async () => {
  as(new Map());
  for (let index = 0; index < 20; index += 1) {
    const attempt = await countSignedOutTry("signIn", OWNER);
    expect(attempt.ok).toBe(true);
    await attempt.giveBack();
  }
});

it("marks no browser for an email without an account", async () => {
  as(new Map());
  await rememberBrowser("nobody@example.com");
  expect(world.jar.size).toBe(0);
});
