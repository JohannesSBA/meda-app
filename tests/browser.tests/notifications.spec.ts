import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

test("sends signed-out visitors from notifications to sign in", async ({ page }) => {
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("signed-in", () => {
  // A person only this worker uses, so parallel tests sharing the database don't collide.
  const userId = `e2e-${randomUUID()}`;
  const database = openTestDatabase();
  let eventId: string;

  test.beforeAll(async () => {
    const { events, notifications } = database.schema;
    [{ id: eventId }] = await database.db
      .insert(events)
      .values({
        title: "Saturday 5-a-side",
        kind: "Pickup game",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsAt: new Date("2099-12-19T13:00:00Z"),
        durationMinutes: 90,
        priceSantim: 15000,
        capacity: 10,
      })
      .returning({ id: events.id });
    await addPeople(database.db, userId);
    await database.db.insert(notifications).values([
      { userId, kind: "event_changed", eventId, createdAt: new Date("2026-12-17T09:00:00Z") },
      { userId, kind: "booking_confirmed", eventId, createdAt: new Date("2026-12-18T09:00:00Z") },
    ]);
  });

  test.afterAll(async () => {
    // Notifications go with their event (on delete cascade).
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.close();
  });

  test("the bell counts unread notifications, and marking them read clears it", async ({ context, page }) => {
    await signInAs(context, { id: userId, name: "Abebe Bikila" });
    await page.goto("/dashboard");
    const header = page.getByRole("banner");
    await header.getByRole("link", { name: "Notifications, 2 unread" }).click();

    await expect(page).toHaveURL(/\/notifications$/);
    const items = page.getByRole("region", { name: "Your notifications" }).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("Your booking is confirmed");

    await page.getByRole("button", { name: "Mark “Your booking is confirmed” as read" }).click();
    await expect(header.getByRole("link", { name: "Notifications, 1 unread" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Mark “Your booking/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(header.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
  });
});
