// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { countAttempt } from "@/lib/auth/attempt-limits";
import { authAttempts } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";

const NOW = new Date("2027-01-15T09:00:00Z");
const minutesLater = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

let test: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => void (test = await createTestDb()));
afterAll(() => test.close());
beforeEach(() => test.db.delete(authAttempts));

function attempt(change: Partial<Parameters<typeof countAttempt>[1]> = {}) {
  return countAttempt(test.db, { kind: "signIn", email: "abebe@example.com", address: "196.188.1.1", secret: "secret", now: NOW, ...change });
}
/** Tries `times` times and says how many were allowed. */
async function allowed(times: number, change: (index: number) => Parameters<typeof attempt>[0]): Promise<number> {
  let count = 0;
  for (let index = 0; index < times; index += 1) if (await attempt(change(index))) count += 1;
  return count;
}

describe("countAttempt", () => {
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
    expect(await attempt({ kind: "useCode" })).toBe(true);
  });

  it("starts afresh when the window is over, and refused tries don't make it longer", async () => {
    await allowed(10, () => ({}));
    expect(await attempt({ now: minutesLater(14) })).toBe(false);
    expect(await attempt({ now: minutesLater(15) })).toBe(true);
    expect(await attempt({ now: minutesLater(16) })).toBe(true);
  });

  it("counts tries that arrive together", async () => {
    const answers = await Promise.all(Array.from({ length: 15 }, () => attempt()));
    expect(answers.filter(Boolean)).toHaveLength(10);
  });

  it("stores no email or address, and clears out old rows", async () => {
    await attempt({ email: "old@example.com" });
    await attempt({ now: minutesLater(60) });
    const rows = await test.db.select().from(authAttempts);
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toMatch(/example|196\.188/);
  });
});
