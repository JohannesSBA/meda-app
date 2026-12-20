import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "./database";
import { signInAs } from "./session";

/** A paid event held by a red flag stays off search until an admin lets it go live (issue #86). */
test.describe("red-flag review", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const word = `gala${tag}`;
  const title = `Gala ${word} night`;
  const hostId = `review-host-${tag}`;
  let eventId = "";

  test.beforeAll(async () => {
    const { events, userProfiles } = database.schema;
    const [row] = await database.db
      .insert(events)
      .values({
        title,
        kind: "Concert",
        venue: "Millennium Hall",
        area: "Bole",
        latitude: 8.99,
        longitude: 38.79,
        startsAt: new Date(Date.UTC(2099, 3, 1, 16)),
        durationMinutes: 120,
        priceSantim: 150_000,
        capacity: 100,
        organizerId: hostId,
        reviewHeldAt: new Date(),
        reviewFlags: ["new-account-high-price"],
      })
      .returning({ id: events.id });
    eventId = row.id;
    await database.db.insert(userProfiles).values({ userId: hostId, name: `Host ${tag}` });
  });

  test.afterAll(async () => {
    const { events, adminActions, notifications, userProfiles } = database.schema;
    await database.db.delete(adminActions).where(eq(adminActions.targetId, eventId));
    await database.db.delete(notifications).where(eq(notifications.eventId, eventId));
    await database.db.delete(events).where(eq(events.id, eventId));
    await database.db.delete(userProfiles).where(eq(userProfiles.userId, hostId));
    await database.close();
  });

  test("the held event is hidden and can't be booked until an admin lets it go live", async ({ browser }) => {
    const visitor = await browser.newContext();
    await signInAs(visitor, { id: `visitor-${tag}`, name: "Visitor", email: "visitor@example.com" });
    const page = await visitor.newPage();
    await page.goto(`/events?q=${word}`);
    await expect(page.getByRole("link", { name: title })).toHaveCount(0);
    await page.goto(`/events/${eventId}`);
    await expect(page.getByText("Meda is checking this event before it takes bookings. Check back soon.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Book/ })).toHaveCount(0);

    const host = await browser.newContext();
    await signInAs(host, { id: hostId, name: `Host ${tag}`, email: "host@example.com" });
    const hostPage = await host.newPage();
    await hostPage.goto(`/events/${eventId}`);
    await expect(hostPage.getByRole("status").filter({ hasText: "Meda is checking this event before it goes live." })).toBeVisible();
    await host.close();

    const admin = await browser.newContext();
    await signInAs(admin, { id: E2E_ADMIN_ID, name: "Meda Owner", email: "owner@example.com" });
    const adminPage = await admin.newPage();
    await adminPage.goto("/admin/reviews");
    const row = adminPage.getByRole("article", { name: title });
    await expect(row).toContainText("New account with a high price");
    await expect(row).toContainText("0 guests paid");
    await row.getByRole("button", { name: `Let ${title} go live` }).click();
    await expect(adminPage.getByRole("status").filter({ hasText: "The event is live and the host was told." })).toBeVisible();
    await expect(adminPage.getByRole("article", { name: title })).toHaveCount(0);
    await admin.close();

    await page.goto(`/events?q=${word}`);
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await page.goto(`/events/${eventId}`);
    await expect(page.getByRole("button", { name: /^Book/ })).toBeVisible();
    await visitor.close();
  });

  test("the review page is a 404 for anyone but admins", async ({ context, page }) => {
    await signInAs(context, { id: `nosy-${tag}`, name: "Nosy", email: "nosy@example.com" });
    await page.goto("/admin/reviews");
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Let .* go live$/ })).toHaveCount(0);
  });
});
