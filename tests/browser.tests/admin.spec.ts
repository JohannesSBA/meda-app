import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { openRow, openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/** The admin page (issue #80): find, ban and delete, with every action logged. */
test.describe("admin page", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const hostId = `admin-host-${tag}`;
  const hostName = `Dawit ${tag}`;
  const eventIds: string[] = [];

  async function addEvent(title: string, organizerId = hostId): Promise<string> {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title,
        kind: "running",
        venue: "Friendship Park",
        area: "Bole",
        latitude: 8.99,
        longitude: 38.78,
        startsAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        durationMinutes: 60,
        priceSantim: 0,
        capacity: 20,
        organizerId,
      })
      .returning({ id: database.schema.events.id });
    eventIds.push(row.id);
    return row.id;
  }

  test.beforeAll(async () => {
    await addPeople(database.db, person(hostId, hostName));
  });

  test.afterAll(async () => {
    const { accountBans, adminActions, bookings, events, users } = database.schema;
    if (eventIds.length) {
      await database.db.delete(bookings).where(inArray(bookings.eventId, eventIds));
      await database.db.delete(adminActions).where(inArray(adminActions.targetId, eventIds));
      await database.db.delete(events).where(inArray(events.id, eventIds));
    }
    await database.db.delete(adminActions).where(eq(adminActions.targetId, hostId));
    await database.db.delete(accountBans).where(eq(accountBans.userId, hostId));
    await database.db.delete(users).where(eq(users.id, hostId));
    await database.close();
  });

  test("is a 404 for everyone else, and only admins get the menu link", async ({ browser }) => {
    const context = await browser.newContext();
    await signInAs(context, { id: hostId, name: hostName });
    const page = await context.newPage();
    await page.goto("/admin");
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByRole("main").getByRole("link", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
    await context.close();

    const adminContext = await browser.newContext();
    await signInAs(adminContext, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    const admin = await adminContext.newPage();
    await admin.goto("/profile");
    await admin.getByRole("main").getByRole("link", { name: "Admin", exact: true }).click();
    await expect(admin.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
    await expect(admin.getByRole("link", { name: "Refunds" })).toHaveAttribute("href", "/admin/refunds");
    await adminContext.close();
  });

  test("deletes an event only once its title is typed, and logs it", async ({ context, page }) => {
    const title = `Fake run ${tag}`;
    const eventId = await addEvent(title);
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    await page.goto(`/admin?q=${encodeURIComponent(title)}`);

    const row = page.getByRole("listitem", { name: title });
    await openRow(row);
    await row.getByLabel(`Delete the event ${title}`).click();
    await row.getByLabel("Reason").fill("Not a real event");
    await row.getByLabel(`Type “${title}” to confirm`).fill("Fake run");
    await row.getByRole("button", { name: "Delete event for good" }).click();
    // A mistyped title stays beside the field, with what was typed, so the admin can fix it there.
    const confirm = row.getByLabel(`Type “${title}” to confirm`);
    await expect(confirm).toHaveAccessibleDescription("The name you typed doesn't match, so nothing was deleted.");
    await expect(row.getByLabel("Reason")).toHaveValue("Not a real event");

    await confirm.fill(title.toUpperCase());
    await row.getByRole("button", { name: "Delete event for good" }).click();
    await expect(toast(page, "Event deleted. Its guests have been told.")).toBeVisible();
    await expect(page.getByRole("listitem", { name: title })).toContainText("Cancelled");
    await expect(page.getByRole("region", { name: "Recent admin actions" })).toContainText(`Deleted the event ${title}`);

    const [saved] = await database.db.select().from(database.schema.events).where(eq(database.schema.events.id, eventId));
    expect(saved.cancelledAt).not.toBeNull();
  });

  test("a banned host's events disappear for everyone, and the admin page says why", async ({ browser }) => {
    const title = `Hidden run ${tag}`;
    const eventId = await addEvent(title);
    await database.db.insert(database.schema.accountBans).values({ userId: hostId, reason: "Fake events", bannedBy: E2E_ADMIN_ID, bannedAt: new Date() });

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    await guest.goto(`/events/${eventId}`);
    await expect(guest.getByRole("heading", { level: 1, name: "We couldn't find that event" })).toBeVisible();
    await guest.goto(`/events?q=${encodeURIComponent(title)}`);
    await expect(guest.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
    await guestContext.close();

    // The banned host's own session no longer counts, even though their cookie still vouches for them.
    const hostContext = await browser.newContext();
    await signInAs(hostContext, { id: hostId, name: hostName });
    const host = await hostContext.newPage();
    await host.goto("/dashboard");
    await expect(host).toHaveURL(/\/auth\/sign-in/);
    await hostContext.close();

    // Someone who already holds spots keeps the page, so they can still cancel before it starts.
    const holderId = `admin-holder-${tag}`;
    await addPeople(database.db, holderId);
    await database.db.insert(database.schema.bookings).values({ eventId, userId: holderId, spots: 1, status: "confirmed" });
    const holderContext = await browser.newContext();
    await signInAs(holderContext, { id: holderId, name: "Hana" });
    const holder = await holderContext.newPage();
    await holder.goto(`/events/${eventId}`);
    await expect(holder.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(holder.getByRole("button", { name: "Cancel booking" })).toBeVisible();
    await holderContext.close();

    const adminContext = await browser.newContext();
    await signInAs(adminContext, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    const admin = await adminContext.newPage();
    await admin.goto(`/admin?q=${encodeURIComponent(tag)}`);
    const account = admin.getByRole("listitem", { name: hostName });
    await expect(account).toContainText("Banned");
    await openRow(account);
    await expect(account).toContainText("Fake events");
    await expect(account.getByRole("button", { name: `Lift the ban on ${hostName}` })).toBeVisible();
    await expect(account.getByRole("button", { name: `View Meda as ${hostName}` })).toHaveCount(0);
    await expect(admin.getByRole("listitem", { name: title })).toContainText("Hidden: host is banned");
    await adminContext.close();
  });

  test("won't let admins ban or delete themselves", async ({ context, page }) => {
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    await page.goto(`/admin?q=${E2E_ADMIN_ID}`);
    const me = page.getByRole("listitem", { name: "Meda Owner" });
    await openRow(me);
    await expect(me.getByText("Admins can't be banned or deleted here.")).toBeVisible();
    await expect(me.getByRole("button")).toHaveCount(0);
  });

  test("an admin can open View as on someone, and while viewing, the banner shows and money and the account are off", async ({ browser }) => {
    const adminContext = await browser.newContext();
    await signInAs(adminContext, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    const admin = await adminContext.newPage();
    await admin.goto(`/admin?q=${encodeURIComponent(hostName)}`);
    const account = admin.getByRole("listitem", { name: hostName });
    await openRow(account);
    await expect(account.getByRole("button", { name: `View Meda as ${hostName}` })).toBeVisible();
    await adminContext.close();

    const title = `Viewed run ${tag}`;
    const eventId = await addEvent(title);
    const context = await browser.newContext();
    await signInAs(context, { id: `viewed-${tag}`, name: "Hana Viewed", impersonatedBy: E2E_ADMIN_ID });
    const page = await context.newPage();
    await page.goto(`/events/${eventId}`);
    const banner = page.getByRole("region", { name: "Viewing as someone else" });
    await expect(banner).toContainText("You're viewing Meda as Hana Viewed.");
    await expect(banner.getByRole("button", { name: "Stop viewing" })).toBeVisible();

    await page.getByRole("button", { name: /^Book/ }).first().click();
    await expect(toast(page, "That's off while a Meda admin is viewing Meda as this person.").first()).toBeVisible();
    const booked = await database.db.select().from(database.schema.bookings).where(eq(database.schema.bookings.eventId, eventId));
    expect(booked).toEqual([]);

    await page.goto("/settings");
    await openSection(page, "Name");
    await page.getByLabel("Your name").fill("Someone Else");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(toast(page, "That's off while a Meda admin is viewing Meda as this person.").first()).toBeVisible();
    await page.reload();
    await openSection(page, "Password");
    await page.getByLabel("Current password", { exact: true }).fill("old-secret-1");
    await page.getByLabel("New password", { exact: true }).fill("new-secret-1");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(toast(page, "That's off while a Meda admin is viewing Meda as this person.").first()).toBeVisible();

    // Cancelling an event the person hosts would owe its guests refunds, so it's off too.
    const hostedId = await addEvent(`Viewed host run ${tag}`, `viewed-${tag}`);
    await page.goto(`/events/${hostedId}/manage`);
    await openSection(page, "More");
    await page.getByLabel("I understand: cancel the event for everyone").check();
    await page.getByRole("button", { name: "Cancel event" }).click();
    await expect(toast(page, "That's off while a Meda admin is viewing Meda as this person.").first()).toBeVisible();
    const [hosted] = await database.db.select().from(database.schema.events).where(eq(database.schema.events.id, hostedId));
    expect(hosted.cancelledAt).toBeNull();
    await context.close();
  });

  test("people using their own account see no banner", async ({ context, page }) => {
    await signInAs(context, { id: `own-${tag}`, name: "Own Account" });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Viewing as someone else" })).toHaveCount(0);
  });
});
