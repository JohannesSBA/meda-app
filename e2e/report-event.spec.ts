import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "./database";
import { signInAs } from "./session";

/** Guests report an event; enough reports pause it, and an admin dismisses them (issue #85). */
test.describe("reporting an event", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const title = `Suspicious ${tag} concert`;
  const guests = [`rg1-${tag}`, `rg2-${tag}`, `rg3-${tag}`];
  let eventId = "";

  test.beforeAll(async () => {
    const { events, bookings, eventReports, userProfiles } = database.schema;
    const [row] = await database.db
      .insert(events)
      .values({
        title,
        kind: "Concert",
        venue: "Millennium Hall",
        area: "Bole",
        latitude: 8.99,
        longitude: 38.79,
        startsAt: new Date(Date.UTC(2099, 2, 1, 16)),
        durationMinutes: 120,
        priceSantim: 0,
        capacity: 100,
        organizerId: `host-${tag}`,
      })
      .returning({ id: events.id });
    eventId = row.id;
    await database.db.insert(userProfiles).values({ userId: `host-${tag}`, name: `Host ${tag}` });
    await database.db.insert(bookings).values(guests.map((userId) => ({ eventId, userId, spots: 1, status: "confirmed" as const })));
    // Two guests who booked already reported it; the third does it in the browser.
    await database.db.insert(eventReports).values(guests.slice(0, 2).map((reporterId) => ({ eventId, reporterId, reason: "fake" as const, reporterBooked: true })));
  });

  test.afterAll(async () => {
    const { events, adminActions, userProfiles } = database.schema;
    await database.db.delete(adminActions).where(eq(adminActions.targetId, eventId));
    await database.db.delete(events).where(eq(events.id, eventId));
    await database.db.delete(userProfiles).where(eq(userProfiles.userId, `host-${tag}`));
    await database.close();
  });

  test("a third guest's report pauses bookings, and an admin's dismissal reopens them", async ({ browser }) => {
    const guest = await browser.newContext();
    await signInAs(guest, { id: guests[2], name: "Guest Three", email: "three@example.com" });
    const page = await guest.newPage();
    await page.goto(`/events/${eventId}`);
    await page.getByText("Report this event").click();
    await page.getByRole("radio", { name: "The host didn't show up" }).check();
    await page.getByLabel("Anything Meda should know (optional)").fill("The venue says there is no such concert.");
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Thanks. Meda will look into it.")).toBeVisible();
    await guest.close();

    const visitor = await browser.newContext();
    await signInAs(visitor, { id: `visitor-${tag}`, name: "Visitor", email: "visitor@example.com" });
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`/events/${eventId}`);
    await expect(visitorPage.getByText("Guests reported this event, so Meda paused bookings and payments while it looks into it.")).toBeVisible();
    await expect(visitorPage.getByRole("button", { name: /^Book/ })).toHaveCount(0);

    const admin = await browser.newContext();
    await signInAs(admin, { id: E2E_ADMIN_ID, name: "Meda Owner", email: "owner@example.com" });
    const adminPage = await admin.newPage();
    await adminPage.goto("/admin/reports");
    const row = adminPage.getByRole("article", { name: title });
    await expect(row).toContainText("Sales paused");
    await expect(row).toContainText("3 reports, 3 from guests who booked");
    await expect(row).toContainText("The venue says there is no such concert.");
    await row.getByRole("button", { name: `Dismiss the reports on ${title} and reopen sales` }).click();
    await expect(adminPage.getByRole("status").filter({ hasText: "Reports dismissed." })).toBeVisible();
    await expect(adminPage.getByRole("article", { name: title })).toHaveCount(0);
    await admin.close();

    await visitorPage.reload();
    await expect(visitorPage.getByRole("button", { name: /^Book/ })).toBeVisible();
    await visitor.close();
  });

  test("the reports page is a 404 for anyone but admins", async ({ context, page }) => {
    await signInAs(context, { id: `nosy-${tag}`, name: "Nosy", email: "nosy@example.com" });
    await page.goto("/admin/reports");
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Dismiss the reports/ })).toHaveCount(0);
  });
});
