// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { securityEvents, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { claimAlert, countRefusals, deleteOldSecurityEvents, findUserIdByEmail, readSecurityReport, releaseAlert, saveSecurityEvent } from "@/lib/security-log/queries";

const NOW = new Date("2026-12-23T10:20:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 60 * 60_000);

let test: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => {
  test = await createTestDb();
  await addPeople(test.db, "abebe", "hana");
});
afterAll(() => test.close());
beforeEach(async () => void (await test.db.delete(securityEvents)));

const refuse = (userId: string | null, now = NOW, limit: "signIn" | "book" = "signIn") => saveSecurityEvent(test.db, { kind: "refused", limit, userId, times: 1, now });

describe("security records (MED-47)", () => {
  it("keeps one row an hour for each account and limit, with how often, even at the same moment", async () => {
    await Promise.all([...Array(20).keys()].map(() => refuse(null)));
    await refuse("abebe");
    await refuse("abebe", hoursAgo(1));
    await refuse(null, NOW, "book");
    const rows = await test.db.select().from(securityEvents);
    expect(rows.map(({ times }) => times).sort((a, b) => a - b)).toEqual([1, 1, 1, 20]);
    expect(await countRefusals(test.db, { limit: "signIn", now: NOW })).toBe(21);
    expect(await countRefusals(test.db, { limit: "newEvent", now: NOW })).toBe(0);
  });

  it("lets one caller an hour send the alert for a limit", async () => {
    const claims = await Promise.all([...Array(5).keys()].map(() => claimAlert(test.db, { limit: "signIn", now: NOW })));
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await claimAlert(test.db, { limit: "book", now: NOW })).toBe(true);
    expect(await claimAlert(test.db, { limit: "signIn", now: new Date("2026-12-23T11:00:00Z") })).toBe(true);
    await releaseAlert(test.db, { limit: "signIn", now: NOW });
    expect(await claimAlert(test.db, { limit: "signIn", now: NOW })).toBe(true);
  });

  it("counts the last 7 days for admins, with the busiest hour", async () => {
    for (const userId of [null, "abebe", "hana"]) await refuse(userId, hoursAgo(2));
    await refuse("abebe");
    await refuse("abebe", NOW, "book");
    await refuse("abebe", hoursAgo(8 * 24), "book");
    await saveSecurityEvent(test.db, { kind: "password", userId: "hana", now: NOW });
    await claimAlert(test.db, { limit: "signIn", now: NOW });
    expect(await readSecurityReport(test.db, NOW)).toEqual({
      refusals: [
        { limit: "signIn", times: 4, accounts: 2, busiest: { hour: new Date("2026-12-23T08:00:00Z"), times: 3 } },
        { limit: "book", times: 1, accounts: 1, busiest: { hour: new Date("2026-12-23T10:00:00Z"), times: 1 } },
      ],
      events: [{ kind: "password", times: 1 }],
    });
  });

  it("deletes records after 90 days, and an account's with the account", async () => {
    await refuse(null, hoursAgo(91 * 24));
    await refuse(null, hoursAgo(89 * 24));
    expect(await deleteOldSecurityEvents(test.db, NOW)).toBe(1);
    await addPeople(test.db, "gone");
    await refuse("gone");
    await test.db.delete(users).where(eq(users.id, "gone"));
    expect(await test.db.select().from(securityEvents)).toHaveLength(1);
  });

  it("finds an account however its email was typed", async () => {
    const [{ email }] = await test.db.select().from(users).where(eq(users.id, "abebe"));
    expect(await findUserIdByEmail(test.db, ` ${email.toUpperCase()} `)).toBe("abebe");
    expect(await findUserIdByEmail(test.db, "nobody@example.com")).toBeNull();
  });
});
