import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { E2E_CRON_SECRET, openTestDatabase } from "./database";
import { signInAs } from "./session";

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
    // A hold with a few seconds left, as if the guest booked nearly 15 minutes ago.
    await database.db.insert(database.schema.bookings).values({ eventId, userId: guest, spots: 2, status: "pending", holdExpiresAt: new Date(Date.now() + 4000) });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.notifications).where(inArray(database.schema.notifications.userId, [guest]));
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.close();
  });

  test("counts down, frees the spots when time runs out, and tells the guest", async ({ context, page, request }) => {
    await signInAs(context, { id: guest, name: "Derartu Tulu", email: "derartu@example.com" });
    await page.goto(`/events/${eventId}`);
    await expect(page.getByText("2 spots held for you.")).toBeVisible();
    await expect(page.getByRole("timer")).toHaveText(/^0:0\d left to pay$/);

    // When it runs out, the page shows the booking form again.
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
