// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { limitCounts } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { countTry, uncountTry } from "@/lib/limits/count";
import { accountEvent, type LimitName } from "@/lib/limits/rules";

const NOW = new Date("2027-01-15T09:00:00Z");
const minutesLater = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

let test: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => void (test = await createTestDb()));
afterAll(() => test.close());
beforeEach(() => test.db.delete(limitCounts));

type Change = { limit?: Extract<LimitName, "signIn" | "useCode">; email?: string; address?: string; now?: Date };

function answer({ limit = "signIn", email = "abebe@example.com", address = "196.188.1.1", now = NOW }: Change = {}) {
  return countTry(test.db, { limit, who: { email, address }, secret: "secret", now });
}
async function attempt(change: Change = {}): Promise<boolean> {
  return (await answer(change)).ok;
}
/** Tries `times` times and says how many were allowed. */
async function allowed(times: number, change: (index: number) => Change): Promise<number> {
  let count = 0;
  for (let index = 0; index < times; index += 1) if (await attempt(change(index))) count += 1;
  return count;
}

describe("countTry", () => {
  it("allows ten sign-ins for one email, from anywhere, then refuses", async () => {
    expect(await allowed(12, (index) => ({ address: `10.0.0.${index}` }))).toBe(10);
  });

  it("allows a hundred sign-ins from one address, whatever the email, then refuses", async () => {
    expect(await allowed(102, (index) => ({ email: `person-${index}@example.com` }))).toBe(100);
  });

  it("treats an email in capitals or with spaces as the same one", async () => {
    await allowed(10, () => ({}));
    expect(await attempt({ email: " Abebe@Example.com " })).toBe(false);
  });

  it("counts each kind of try on its own", async () => {
    await allowed(10, () => ({}));
    expect(await attempt()).toBe(false);
    expect(await attempt({ limit: "useCode" })).toBe(true);
  });

  it("starts afresh when the window is over, and refused tries don't make it longer", async () => {
    await allowed(10, () => ({}));
    expect(await attempt({ now: minutesLater(14) })).toBe(false);
    expect(await attempt({ now: minutesLater(15) })).toBe(true);
    expect(await attempt({ now: minutesLater(16) })).toBe(true);
  });

  it("says how long to wait, rounded up to a whole minute", async () => {
    await allowed(10, () => ({}));
    expect(await answer()).toEqual({ ok: false, waitMinutes: 15 });
    expect(await answer({ now: minutesLater(13.5) })).toEqual({ ok: false, waitMinutes: 2 });
    expect(await answer({ now: minutesLater(14.9) })).toEqual({ ok: false, waitMinutes: 1 });
  });

  it("waits for the last of the reached limits", async () => {
    await allowed(10, () => ({ address: "10.0.0.1" }));
    await allowed(100, (index) => ({ email: `person-${index}@example.com`, now: minutesLater(5) }));
    expect(await answer({ now: minutesLater(6) })).toEqual({ ok: false, waitMinutes: 14 });
  });

  it("refuses to count without everyone the limit counts by", async () => {
    await expect(attempt({ email: "" })).rejects.toThrow("counts by email");
  });

  it("counts tries that arrive together", async () => {
    const answers = await Promise.all(Array.from({ length: 15 }, () => attempt()));
    expect(answers.filter(Boolean)).toHaveLength(10);
  });

  it("stores no email or address, and clears out old rows", async () => {
    await attempt({ email: "old@example.com" });
    await attempt({ now: minutesLater(60) });
    const rows = await test.db.select().from(limitCounts);
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toMatch(/example|196\.188/);
  });

  it("gives people in a partner their own number, and counts each event on its own", async () => {
    const send = async (event: string, isPartner: boolean) => (await countTry(test.db, { limit: "messageGuests", who: { accountEvent: accountEvent("host", event) }, isPartner, secret: "secret", now: NOW })).ok;
    const sent = async (event: string, isPartner: boolean) => {
      let count = 0;
      for (let index = 0; index < 12; index += 1) if (await send(event, isPartner)) count += 1;
      return count;
    };
    expect([await sent("one", false), await sent("two", true)]).toEqual([5, 10]);
  });

  it("limits an invited address for partners too", async () => {
    const invite = async (account: string) => (await countTry(test.db, { limit: "inviteStaff", who: { account, email: "sara@example.com" }, isPartner: true, secret: "secret", now: NOW })).ok;
    expect([await invite("a"), await invite("b"), await invite("c"), await invite("d")]).toEqual([true, true, true, false]);
  });
});

describe("uncountTry", () => {
  const giveBack = () => uncountTry(test.db, { limit: "signIn", who: { email: "abebe@example.com", address: "196.188.1.1" }, secret: "secret" });

  it("leaves no trace of the only try", async () => {
    await attempt();
    await giveBack();
    expect(await test.db.select().from(limitCounts)).toEqual([]);
    await giveBack();
    expect(await allowed(12, () => ({}))).toBe(10);
  });

  it("takes one off, and only one", async () => {
    await allowed(10, () => ({}));
    await giveBack();
    expect([await attempt(), await attempt()]).toEqual([true, false]);
  });
});
