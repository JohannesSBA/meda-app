import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

test("sends signed-out visitors from your events to sign in", async ({ page }) => {
  await page.goto("/my-events");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("signed-in", () => {
  // A person only this worker uses, so parallel tests sharing the database don't collide.
  const userId = `e2e-${randomUUID()}`;
  const database = openTestDatabase();
  let ids: string[] = [];

  test.beforeAll(async () => {
    const { events, bookings } = database.schema;
    const starts = Date.UTC(2099, 0, 10, 13);
    const event = (index: number, organizerId: string) => ({
      title: `Hosted game ${String(index + 1).padStart(2, "0")}`,
      kind: "Pickup game",
      venue: "Bole community pitch",
      area: "Bole",
      latitude: 8.9935,
      longitude: 38.7861,
      startsAt: new Date(starts + index * 60 * 60 * 1000),
      durationMinutes: 90,
      priceSantim: 15000,
      capacity: 10,
      organizerId,
    });
    const hosted = await database.db
      .insert(events)
      .values(Array.from({ length: 20 }, (_, index) => event(index + 1, userId)))
      .returning({ id: events.id });
    const [booked] = await database.db
      .insert(events)
      .values({ ...event(0, "someone-else"), title: "Booked futsal" })
      .returning({ id: events.id });
    await addPeople(database.db, userId);
    await database.db.insert(bookings).values({ eventId: booked.id, userId, spots: 2, status: "confirmed" });
    ids = [booked.id, ...hosted.map((row) => row.id)];
  });

  test.afterAll(async () => {
    // Bookings go with their events (on delete cascade).
    await database.db.delete(database.schema.events).where(inArray(database.schema.events.id, ids));
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, userId));
    await database.close();
  });

  test("lists hosted and booked events and pages through them", async ({ context, page }) => {
    await signInAs(context, { id: userId, name: "Abebe Bikila" });
    await page.goto("/my-events");

    const upcoming = page.getByRole("region", { name: "Coming up" }).getByRole("listitem");
    await expect(upcoming).toHaveCount(20);
    await expect(upcoming.first()).toContainText("Booked futsal");
    await expect(upcoming.first()).toContainText("Booked 2 spots");
    await expect(upcoming.nth(1)).toContainText("You're hosting");

    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/\/my-events\?page=2$/);
    await expect(upcoming).toHaveCount(1);
    await expect(upcoming.first()).toContainText("Hosted game 21");
  });
});
