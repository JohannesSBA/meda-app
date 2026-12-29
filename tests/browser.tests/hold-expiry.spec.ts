import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { E2E_CRON_SECRET, openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

/** How long the seeded hold lasts if nothing ends it; far longer than the test's start-up. */
const HOLD_MS = 10 * 60_000;

test.describe("paid holds that run out", () => {
  const database = openTestDatabase();
  const guest = `guest-${randomUUID()}`;
  let eventId = "";

  test.beforeAll(async () => {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title: `Held ${randomUUID().slice(0, 8)} run`,
        kind: "Group run",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.0108,
        longitude: 38.7613,
        startsAt: new Date(Date.UTC(2099, 0, 9, 4)),
        durationMinutes: 90,
        priceSantim: 20000,
        capacity: 10,
        organizerId: `host-${randomUUID()}`,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
    // A fresh hold. The test ends it itself once the page has shown it, so a slow start can't.
    await addPeople(database.db, guest);
    await database.db.insert(database.schema.bookings).values({ eventId, userId: guest, spots: 2, status: "pending", holdExpiresAt: new Date(Date.now() + HOLD_MS) });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, guest));
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.close();
  });

  test("counts down, frees the spots when time runs out, and tells the guest", async ({ context, page, request }) => {
    await signInAs(context, { id: guest, name: "Derartu Tulu" });
    // The browser's clock is the test's to move; the server keeps real time.
    await page.clock.install();
    await page.goto(`/events/${eventId}`);
    await expect(page.getByText("2 spots held for you.")).toBeVisible();
    await expect(page.getByRole("timer")).toHaveText(/^\d+:\d\d left to pay$/);

    // The hold runs out: on the server (its expiry moves into the past) and in the browser (its
    // clock jumps past the hold's end). The page then shows the booking form again.
    await database.db
      .update(database.schema.bookings)
      .set({ holdExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(database.schema.bookings.userId, guest));
    await page.clock.fastForward(HOLD_MS + 5000);
    await expect(page.getByRole("button", { name: "Book" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("2 spots held for you.")).toHaveCount(0);

    // The scheduled job refuses strangers, then ends the hold and notifies the guest. The phone and
    // desktop runs share the database, so either run's request may end this guest's hold: check the
    // booking itself, not how many holds this request ended.
    expect((await request.get("/api/cron/end-lapsed-holds")).status()).toBe(401);
    const run = await request.get("/api/cron/end-lapsed-holds", { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
    expect(run.status()).toBe(200);
    const [booking] = await database.db
      .select({ status: database.schema.bookings.status })
      .from(database.schema.bookings)
      .where(eq(database.schema.bookings.userId, guest));
    expect(booking.status).toBe("cancelled");

    await page.goto("/notifications");
    await expect(page.getByText("Your hold ended before you paid")).toBeVisible();
  });
});
