import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray, like } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { openRow } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { confirmEmail, signUp } from "@/tests/support/browser/sign-up";

/**
 * Meda with its public side off (MED-59), as during the venue beta. The flag is global, so
 * playwright.config.ts runs this file alone, after every other spec.
 */
test.describe.configure({ mode: "serial" });
test.describe("with the public side off", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const host = person(`host-${tag}`, "Sara Host");
  const guest = person(`guest-${tag}`, "Dawit Guest");
  const title = `Hidden ${tag} run`;
  let eventId = "";

  async function setFlag(key: "public_marketplace" | "partner_workspace", enabled: boolean) {
    const { featureFlags } = database.schema;
    await database.db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, key));
  }

  test.beforeAll(async () => {
    const { db, schema } = database;
    await addPeople(db, host, guest);
    [{ id: eventId }] = await db
      .insert(schema.events)
      .values({ title, kind: "running", venue: "Meskel Square", area: "Kirkos", latitude: 9.01, longitude: 38.76, startsAt: new Date(Date.UTC(2099, 0, 9, 4)), durationMinutes: 90, priceSantim: 0, capacity: 10, organizerId: host.id })
      .returning({ id: schema.events.id });
  });
  test.beforeEach(() => setFlag("public_marketplace", false));
  test.afterAll(async () => {
    const { db, schema } = database;
    await setFlag("public_marketplace", true);
    await setFlag("partner_workspace", false);
    await db.delete(schema.notifications).where(eq(schema.notifications.eventId, eventId));
    await db.delete(schema.events).where(eq(schema.events.id, eventId));
    await db.delete(schema.organizations).where(like(schema.organizations.name, `% ${tag}`));
    await db.delete(schema.users).where(inArray(schema.users.id, [host.id, guest.id]));
    await db.delete(schema.users).where(like(schema.users.email, `%-${tag}@example.com`));
    await database.close();
  });

  test("visitors get the sign-in page and nothing public", async ({ page, request }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/auth\/sign-in$/);
    await expect(page.getByText("Invited to Meda?")).toBeVisible();

    for (const path of ["/events", "/events?view=map", `/people/${host.id}`, `/events/${eventId}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: /could not be found|couldn't find that event|can't show this profile/ })).toBeVisible();
      await expect(page.getByText(title)).toHaveCount(0);
      await expect(page.getByRole("search")).toHaveCount(0);
      await expect(page.locator('main a[href^="/events"]')).toHaveCount(0);
    }
    expect(await (await request.get(`/events/${eventId}`)).text()).not.toContain(title);
    for (const path of [`/api/events/search?after=2026-01-01T00:00:00.000Z_${eventId}`, "/api/events/in-area?bbox=8.9,38.6,9.1,38.9", `/api/people/${host.id}/events`]) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
    // The pages that say how Meda works stay open.
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("only an invited address can sign up, and the partner isn't asked who sees an event", async ({ page }) => {
    test.slow();
    const { db, schema } = database;
    await setFlag("partner_workspace", true);
    await page.goto("/auth/sign-in");
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page.getByText("Meda is invite-only for now. Use the email address your invite was sent to.")).toBeVisible();
    const stranger = `stranger-${tag}@example.com`;
    await page.getByLabel("Your name").fill("A Stranger");
    await page.getByLabel("Email").fill(stranger);
    await page.getByLabel("Password", { exact: true }).fill("long-enough-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "there's no invite for that address" })).toBeVisible();
    expect(await db.$count(schema.users, eq(schema.users.email, stranger))).toBe(0);

    const [code, email] = [`code-${tag}`, `owner-${tag}@example.com`];
    const [{ id: organizationId }] = await db.insert(schema.organizations).values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
    await db.insert(schema.organizationInvites).values({ organizationId, role: "owner", email, codeHash: hashInviteCode(code), expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
    await page.goto(`/partner-invite/${code}`);
    await page.getByRole("link", { name: "Create account" }).click();
    await signUp(page, { name: "Sara Owner", email, password: "owner-password" });
    await confirmEmail(page, email);
    await page.getByRole("button", { name: "Accept invite" }).click();
    await expect(page).toHaveURL(/\/partner$/);

    await page.goto("/partner/events/new");
    await expect(page.getByRole("button", { name: "Add event" })).toBeVisible();
    await expect(page.locator('[name="visibility"]')).toHaveCount(0);
  });

  test("a regular account can't host or browse, but keeps what it booked", async ({ context, page }) => {
    await setFlag("public_marketplace", true);
    await signInAs(context, guest);
    await page.goto(`/events/${eventId}`);
    const book = page.getByRole("button", { name: "Book 1 spot" });
    await expect(book).toBeEnabled();

    // Switched off while the page is open: the server refuses.
    await setFlag("public_marketplace", false);
    await book.click();
    const { bookings } = database.schema;
    await expect(page.getByRole("alert").or(page.getByRole("heading", { name: "We couldn't find that event" })).first()).toBeVisible();
    expect(await database.db.$count(bookings, eq(bookings.eventId, eventId))).toBe(0);

    await database.db.insert(bookings).values({ eventId, userId: guest.id, spots: 1, status: "confirmed" });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Happening soon" })).toHaveCount(0);
    await expect(page.locator('a[href="/events"], a[href="/events/new"]')).toHaveCount(0);
    await page.getByRole("link", { name: "Show ticket" }).click();
    await page.getByRole("link", { name: "Open the event" }).click();
    await expect(page).toHaveURL(new RegExp(`/events/${eventId}$`));
    await expect(page.getByRole("link", { name: "Show ticket" })).toBeVisible();

    await page.goto("/events/new");
    await expect(page.getByRole("heading", { name: /could not be found/ })).toBeVisible();
  });

  test("an admin still sees all of it, and turning it on opens it for everyone", async ({ context, page, browser }) => {
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    await page.goto(`/events?q=${encodeURIComponent(title)}`);
    await expect(page.getByRole("link", { name: new RegExp(title) }).first()).toBeVisible();
    await expect(page.getByRole("search")).toBeVisible();

    await page.goto("/admin/feature-flags");
    const flag = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Public marketplace" }) });
    await openRow(flag);
    await flag.getByRole("button", { name: /Turn on/ }).click();
    await expect(flag.getByRole("button", { name: /Turn off/ })).toBeVisible();

    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`/events/${eventId}`);
    await expect(visitorPage.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await visitorPage.goto("/");
    await expect(visitorPage).toHaveURL(/\/$/);
    await visitor.close();
    const { featureFlagChanges, featureFlags } = database.schema;
    await database.db.delete(featureFlagChanges).where(eq(featureFlagChanges.key, "public_marketplace"));
    await database.db.update(featureFlags).set({ version: 0 }).where(eq(featureFlags.key, "public_marketplace"));
  });
});
