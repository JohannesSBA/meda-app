import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

test.describe("host manages an event", () => {
  const database = openTestDatabase();
  const host = `host-${randomUUID()}`;
  const guest = `guest-${randomUUID()}`;
  const title = `Managed ${randomUUID().slice(0, 8)} game`;
  let eventId = "";

  test.beforeAll(async () => {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title,
        kind: "5-a-side",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsAt: new Date(Date.UTC(2099, 0, 9, 15)),
        durationMinutes: 90,
        priceSantim: 0,
        capacity: 10,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
    await database.db.insert(database.schema.bookings).values({ eventId, userId: guest, spots: 3, status: "confirmed" });
    await database.db.insert(database.schema.userProfiles).values({ userId: guest, name: "Derartu Tulu" });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.db.delete(database.schema.userProfiles).where(inArray(database.schema.userProfiles.userId, [guest, host]));
    await database.close();
  });

  test("edits with guard rails, sees who's coming, and cancels for everyone", async ({ browser, context, page }) => {
    await signInAs(context, { id: host, name: "Host", email: "host@example.com" });
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await page.goto(`/events/${eventId}`);
    await page.getByRole("link", { name: "Manage event" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Manage event");
    await expect(page.getByText("3 of 10 spots taken")).toBeVisible();
    await expect(page.getByRole("main").getByText("Derartu Tulu")).toBeVisible();

    // Message everyone booked. E2E runs with email off (EMAIL_PROVIDER=none), so nobody is emailed,
    // but the form posts to the action and shows its result.
    await page.getByLabel("Message", { exact: true }).fill("Bring water and studs. See you at 6.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Sent to 0 people.")).toBeVisible();

    // Capacity can't drop below the 3 spots already held.
    await page.getByLabel("Spots", { exact: true }).fill("2");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("People already hold 3 spots, so there must be at least 3.")).toBeVisible();

    await page.getByLabel("Spots", { exact: true }).fill("12");
    await page.getByLabel("Start time (EAT)", { exact: true }).fill("19:00");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("3 of 12 spots taken")).toBeVisible();
    const [notice] = await database.db
      .select({ kind: database.schema.notifications.kind })
      .from(database.schema.notifications)
      .where(eq(database.schema.notifications.userId, guest));
    expect(notice).toEqual({ kind: "event_changed" });

    await page.getByRole("button", { name: "Cancel event" }).click();
    // The box must be ticked first; the browser says so and nothing happens.
    await expect(page.getByText("This event is cancelled. Guests have been told.")).toHaveCount(0);
    await page.getByLabel("I understand: cancel the event for everyone").check();
    await page.getByRole("button", { name: "Cancel event" }).click();
    await expect(page.getByText("This event is cancelled. Guests have been told.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);

    // Guests see it's cancelled, and it leaves search.
    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`/events/${eventId}`);
    await expect(visitorPage.getByText("This event was cancelled.")).toBeVisible();
    await visitorPage.goto(`/events?q=${encodeURIComponent(title)}`);
    await expect(visitorPage.getByRole("link", { name: title })).toHaveCount(0);
    await visitor.close();
  });

  test("is not found for anyone but the host", async ({ context, page }) => {
    await signInAs(context, { id: guest, name: "Derartu Tulu", email: "d@example.com" });
    await page.goto(`/events/${eventId}/manage`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that event");
  });
});
