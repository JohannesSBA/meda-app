import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "./database";
import { signInAs } from "./session";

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
    return { id, name: "Derartu Tulu", email: "derartu@example.com" };
  }
  const bookingsFor = (eventId: string) => database.db.select().from(database.schema.bookings).where(eq(database.schema.bookings.eventId, eventId));
  const paymentsFor = (eventId: string) => database.db.select().from(database.schema.payments).where(eq(database.schema.payments.eventId, eventId));

  test.beforeEach(() => setPayments(false));
  test.afterAll(async () => {
    await setPayments(true);
    const { events, notifications, payments, userProfiles } = database.schema;
    if (paymentIds.length) await database.db.delete(payments).where(inArray(payments.id, paymentIds));
    if (eventIds.length) {
      await database.db.delete(payments).where(inArray(payments.eventId, eventIds));
      await database.db.delete(notifications).where(inArray(notifications.eventId, eventIds));
      await database.db.delete(events).where(inArray(events.id, eventIds));
    }
    if (userIds.length) await database.db.delete(userProfiles).where(inArray(userProfiles.userId, userIds));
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
    await expect(page.getByText(UNAVAILABLE)).toBeVisible();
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
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner", email: "owner@example.com" });
    await page.goto("/admin/refunds");
    await page.getByRole("article").filter({ hasText: txRef }).getByRole("button", { name: "Refund with Chapa" }).click();
    await expect(page.getByRole("status")).toHaveText("Chapa is refunding it. Check back later to confirm it's done.");
    const [saved] = await database.db.select().from(payments).where(eq(payments.id, owed.id));
    expect(saved.status).toBe("refund_pending");
  });
});
