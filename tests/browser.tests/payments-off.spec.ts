import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { openRow, openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/**
 * New payments switched off (MED-16) while guests, hosts and admins use the real screens. The flag
 * is global, so playwright.config.ts runs this file alone, after every other spec.
 */
test.describe.configure({ mode: "serial" });
test.describe("with new payments switched off", () => {
  const database = openTestDatabase();
  const eventIds: string[] = [];
  const userIds: string[] = [];
  const paymentIds: string[] = [];
  const UNAVAILABLE = "Online payments are currently unavailable.";

  async function setPayments(enabled: boolean) {
    const { featureFlags } = database.schema;
    await database.db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "chapa_payments"));
  }
  async function addEvent(priceSantim: number): Promise<string> {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({ title: `Flagged ${randomUUID().slice(0, 8)} run`, kind: "running", venue: "Meskel Square", area: "Kirkos", latitude: 9.01, longitude: 38.76, startsAt: new Date(Date.UTC(2099, 0, 9, 4)), durationMinutes: 90, priceSantim, capacity: 10, organizerId: "host-payments-off-e2e" })
      .returning({ id: database.schema.events.id });
    eventIds.push(row.id);
    return row.id;
  }
  function newGuest() {
    const id = `payments-off-${randomUUID()}`;
    userIds.push(id);
    return { id, name: "Derartu Tulu" };
  }
  const bookingsFor = (eventId: string) => database.db.select().from(database.schema.bookings).where(eq(database.schema.bookings.eventId, eventId));
  const paymentsFor = (eventId: string) => database.db.select().from(database.schema.payments).where(eq(database.schema.payments.eventId, eventId));

  test.beforeEach(() => setPayments(false));
  test.afterAll(async () => {
    await setPayments(true);
    const { events, notifications, payments, users } = database.schema;
    if (paymentIds.length) await database.db.delete(payments).where(inArray(payments.id, paymentIds));
    if (eventIds.length) {
      await database.db.delete(payments).where(inArray(payments.eventId, eventIds));
      await database.db.delete(notifications).where(inArray(notifications.eventId, eventIds));
      await database.db.delete(events).where(inArray(events.id, eventIds));
    }
    if (userIds.length) await database.db.delete(users).where(inArray(users.id, userIds));
    await database.close();
  });

  test("a paid event can't be booked, and a free one still can", async ({ context, page }) => {
    const [paid, free] = [await addEvent(15000), await addEvent(0)];
    await signInAs(context, newGuest());
    await page.goto(`/events/${paid}`);
    await expect(page.getByText(UNAVAILABLE)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Book/ })).toHaveCount(0);

    await page.goto(`/events/${free}`);
    await page.getByRole("button", { name: "Book 1 spot" }).click();
    await expect(page.getByText("You've booked 1 spot.")).toBeVisible();
    expect(await bookingsFor(free)).toMatchObject([{ status: "confirmed", spots: 1 }]);
  });

  test("a screen opened before the switch is refused by the server, with nothing held or charged", async ({ context, page }) => {
    const eventId = await addEvent(15000);
    await setPayments(true);
    await signInAs(context, newGuest());
    await page.goto(`/events/${eventId}`);
    const book = page.getByRole("button", { name: "Book 1 spot" });
    await expect(book).toBeEnabled();

    await setPayments(false);
    await book.click();
    await expect(toast(page, UNAVAILABLE)).toBeVisible();
    expect(await bookingsFor(eventId)).toEqual([]);
    expect(await paymentsFor(eventId)).toEqual([]);
  });

  test("a guest already paying at Chapa still gets their booking", async ({ context, page }) => {
    const eventId = await addEvent(15000);
    await setPayments(true);
    await signInAs(context, newGuest());
    let switchedOff = false;
    await page.route(/\/checkout\//, async (route) => {
      await setPayments(false);
      switchedOff = true;
      await route.continue();
    });
    await page.goto(`/events/${eventId}`);
    await page.getByRole("button", { name: "Book 1 spot" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payment received");
    expect(switchedOff).toBe(true);
    expect(await paymentsFor(eventId)).toMatchObject([{ status: "paid", amountSantim: 15000 }]);
    expect(await bookingsFor(eventId)).toMatchObject([{ status: "confirmed", spots: 1 }]);
  });

  test("hosts see no price or bank account setup", async ({ context, page }) => {
    await signInAs(context, newGuest());
    await page.goto("/events/new");
    await expect(page.getByText(UNAVAILABLE)).toBeVisible();
    await expect(page.getByLabel("Price per spot (ETB)")).toHaveCount(0);
    await page.goto("/settings");
    await openSection(page, "Getting paid");
    await expect(page.getByText("Online payment isn't switched on yet, so there's nothing to set up here.")).toBeVisible();
    await expect(page.getByLabel("Account number")).toHaveCount(0);
  });

  test("an admin can still refund money Meda owes", async ({ context, page }) => {
    const txRef = `meda-${randomUUID().replaceAll("-", "")}`;
    const { payments } = database.schema;
    const [owed] = await database.db
      .insert(payments)
      .values({ txRef, chapaReference: `AP${txRef.slice(-8)}`, amountSantim: 12345, spots: 1, status: "refund_due", payerEmail: "refund-guest@example.com", createdAt: new Date(Date.UTC(2020, 0, 1)) })
      .returning({ id: payments.id });
    paymentIds.push(owed.id);
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    await page.goto("/admin/refunds");
    const refund = page.getByRole("listitem").filter({ hasText: txRef });
    await openRow(refund);
    await refund.getByRole("button", { name: "Refund with Chapa" }).click();
    await expect(toast(page, "Chapa is refunding it. Check back later to confirm it's done.")).toBeVisible();
    const [saved] = await database.db.select().from(payments).where(eq(payments.id, owed.id));
    expect(saved.status).toBe("refund_pending");
  });

  test("a partner publishes an event paid directly with Chapa off, and marks a guest paid (MED-35)", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const [ownerId, guestId] = [`owner-${tag}`, `guest-${tag}`];
    const title = `Pickup ${tag}`;
    const [{ id: organizationId }] = await db
      .insert(schema.organizations)
      .values({ name: `Pitch ${tag}`, dealAmountSantim: 500_000, dealPeriod: "month" })
      .returning({ id: schema.organizations.id });
    const as = async (id: string) => {
      const context = await browser.newContext();
      await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
      await signInAs(context, { id, name: `Name ${id}`, email: `${id}@example.com` });
      return { context, page: await context.newPage() };
    };
    const owner = await as(ownerId);
    const guest = await as(guestId);
    await db.insert(schema.organizationMembers).values({ userId: ownerId, organizationId, role: "owner" });

    const { page } = owner;
    await page.goto("/partner/events/new");
    await page.getByLabel("Name", { exact: true }).fill(title);
    await page.getByLabel("Type", { exact: true }).selectOption("Pickup game");
    await page.getByLabel("Venue", { exact: true }).fill("Bole pitch");
    await page.getByLabel("Area", { exact: true }).fill("Bole");
    await page.getByText("Enter coordinates instead").click();
    await page.getByLabel("Latitude").fill("8.9935");
    await page.getByLabel("Longitude").fill("38.7861");
    await page.getByLabel("Date", { exact: true }).fill(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
    await page.getByLabel("Start time (EAT)").fill("18:00");
    await expect(page.getByRole("group", { name: "How guests pay" })).toHaveCount(0);
    await page.getByLabel("Price per spot (ETB)").fill("150");
    await expect(page.getByRole("radio", { name: "They pay you directly" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Online on Meda" })).toBeDisabled();
    await page.getByRole("radio", { name: "Link only" }).check();
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page).toHaveURL(/\/partner\/events\/[0-9a-f-]{36}$/);
    const eventId = page.url().split("/").at(-1) as string;

    await guest.page.goto(`/events/${eventId}`);
    await guest.page.getByRole("button", { name: "One spot more" }).click();
    await guest.page.getByRole("button", { name: "Book 2 spots" }).click();
    await expect(guest.page.getByText("Pay the organizer 300 ETB.")).toBeVisible();
    await expect(guest.page.getByRole("link", { name: "Show ticket" })).toBeVisible();

    await page.reload();
    const row = page.getByRole("listitem").filter({ hasText: `Name ${guestId}` });
    await expect(row.getByText("300 ETB to pay")).toBeVisible();
    await openRow(row);
    await row.getByText("Mark as paid").click();
    await row.getByLabel("Amount (ETB)").fill("3000");
    await row.getByRole("button", { name: "Save payment" }).click();
    await expect(toast(page, "That's more than what's left to pay.")).toBeVisible();
    await row.getByLabel("Amount (ETB)").fill("300");
    await row.getByLabel("Paid by").selectOption("Telebirr or mobile money");
    await row.getByRole("button", { name: "Save payment" }).click();
    await expect(row.getByText("Paid 300 ETB by mobile money.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Payments" })).toContainText("300 ETB received");
    await guest.page.reload();
    await expect(guest.page.getByText("You've paid the organizer 300 ETB.")).toBeVisible();

    await row.getByRole("button", { name: /^Undo/ }).click();
    await expect(row.getByText("300 ETB to pay")).toBeVisible();

    for (const { context } of [owner, guest]) await context.close();
    const mine = db.select({ id: schema.events.id }).from(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.directPayments).where(inArray(schema.directPayments.eventId, mine));
    await db.delete(schema.events).where(eq(schema.events.organizationId, organizationId));
    await db.delete(schema.organizations).where(eq(schema.organizations.id, organizationId));
    await db.delete(schema.users).where(inArray(schema.users.id, [ownerId, guestId]));
  });
});
