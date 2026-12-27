import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import type { Database } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { reserveSpots } from "@/lib/bookings/reserve";
import { addPeople } from "@/tests/support/test-people";
import { assertTestDatabase, E2E_DATABASE_URL, openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";
import { countHold } from "@/tests/support/test-limits";

const baseEvent = {
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date(Date.UTC(2099, 0, 9, 15)),
  durationMinutes: 90,
  organizerId: "host-booking-e2e",
};

test.describe("booking spots", () => {
  const database = openTestDatabase();
  const eventIds: string[] = [];

  async function addEvent(values: { title: string; priceSantim: number; capacity: number }): Promise<string> {
    await addPeople(database.db, baseEvent.organizerId);
    const [row] = await database.db
      .insert(database.schema.events)
      .values({ ...baseEvent, ...values })
      .returning({ id: database.schema.events.id });
    eventIds.push(row.id);
    return row.id;
  }

  test.afterAll(async () => {
    if (eventIds.length) await database.db.delete(database.schema.events).where(inArray(database.schema.events.id, eventIds));
    await database.close();
  });

  test("books a free event, shows the booking, cancels it and frees the spots", async ({ context, page }) => {
    const guest = `guest-${randomUUID()}`;
    const eventId = await addEvent({ title: `Free ${randomUUID().slice(0, 8)} kickabout`, priceSantim: 0, capacity: 5 });
    await signInAs(context, { id: guest, name: "Derartu Tulu" });

    await page.goto(`/events/${eventId}`);
    await expect(page.getByText("5 of 5 left")).toBeVisible();
    await page.getByRole("button", { name: "One spot more" }).click();
    await expect(page.getByTestId("booking-total")).toHaveText("Free");
    await page.getByRole("button", { name: "Book 2 spots" }).click();

    await expect(page.getByText("You've booked 2 spots.")).toBeVisible();
    await expect(page.getByText("3 of 5 left")).toBeVisible();
    const [row] = await database.db.select().from(database.schema.bookings).where(eq(database.schema.bookings.eventId, eventId));
    expect(row).toMatchObject({ userId: guest, spots: 2, status: "confirmed" });

    await page.getByRole("button", { name: "Cancel booking" }).click();
    await expect(page.getByRole("button", { name: "Book 1 spot" })).toBeVisible();
    await expect(page.getByText("5 of 5 left")).toBeVisible();

    await database.db.delete(database.schema.notifications).where(eq(database.schema.notifications.userId, guest));
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, guest));
  });

  test("shows a checked-in guest when they arrived, with no Cancel button", async ({ context, page }) => {
    const guest = `guest-${randomUUID()}`;
    const eventId = await addEvent({ title: `Checked-in ${randomUUID().slice(0, 8)} run`, priceSantim: 0, capacity: 5 });
    await addPeople(database.db, guest);
    await database.db
      .insert(database.schema.bookings)
      .values({ eventId, userId: guest, spots: 1, status: "confirmed", checkedInAt: new Date(Date.UTC(2099, 0, 9, 14, 45)) });
    await signInAs(context, { id: guest, name: "Derartu Tulu" });

    await page.goto(`/events/${eventId}`);
    await expect(page.getByText("You're checked in.")).toBeVisible();
    await expect(page.getByText(/^Checked in at .+\.$/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Show ticket" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  });

  test("holds spots on a paid event, pays with Chapa and confirms only after verifying", async ({ context, page }) => {
    const guest = `guest-${randomUUID()}`;
    const eventId = await addEvent({ title: `Paid ${randomUUID().slice(0, 8)} game`, priceSantim: 15000, capacity: 10 });
    await signInAs(context, { id: guest, name: "Derartu Tulu" });

    await page.goto(`/events/${eventId}`);
    await expect(page.getByTestId("booking-total")).toHaveText("150 ETB");
    await page.getByRole("button", { name: "One spot more" }).click();
    await page.getByRole("button", { name: "Book 2 spots" }).click();

    // The fake Chapa takes the payment and sends the browser back, like Chapa's checkout.
    await expect(page).toHaveURL(/\/payments\/return\?tx_ref=meda-[0-9a-f]{32}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payment received");
    const [payment] = await database.db.select().from(database.schema.payments).where(eq(database.schema.payments.eventId, eventId));
    expect(payment).toMatchObject({ status: "paid", amountSantim: 30000, userId: guest });

    await page.getByRole("link", { name: "Open the event" }).click();
    await expect(page.getByText("You've booked 2 spots.")).toBeVisible();
    await expect(page.getByText("8 of 10 left")).toBeVisible();

    // Coming back to the return page again changes nothing.
    await page.goto(`/payments/return?tx_ref=${payment.txRef}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Payment received");
    expect(await database.db.select().from(database.schema.notifications).where(eq(database.schema.notifications.eventId, eventId))).toHaveLength(2);

    await database.db.delete(database.schema.payments).where(eq(database.schema.payments.eventId, eventId));
    await database.db.delete(database.schema.notifications).where(eq(database.schema.notifications.eventId, eventId));
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, guest));
  });

  test("never lets two people take the last spot", async () => {
    const eventId = await addEvent({ title: `Last ${randomUUID().slice(0, 8)} spot`, priceSantim: 0, capacity: 1 });
    assertTestDatabase(E2E_DATABASE_URL);
    // Separate connections, so the bookings really race in Postgres.
    const pool = new Pool({ connectionString: E2E_DATABASE_URL, max: 8 });
    const db = drizzle({ client: pool, schema }) as unknown as Database;
    const guests = Array.from({ length: 8 }, (_, i) => ({ id: `racer-${i}-${randomUUID()}` }));
    await addPeople(database.db, ...guests.map((guest) => guest.id));
    try {
      const now = new Date();
      const results = await Promise.all(guests.map((user) => reserveSpots(db, { countHold, eventId, user, spots: 1, now })));

      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok).map((result) => (result.ok ? null : result.reason))).toEqual(
        Array(7).fill("not-enough-spots"),
      );
      const rows = await database.db.select().from(database.schema.bookings).where(eq(database.schema.bookings.eventId, eventId));
      expect(rows).toHaveLength(1);
    } finally {
      const ids = guests.map((guest) => guest.id);
      await database.db.delete(database.schema.notifications).where(inArray(database.schema.notifications.userId, ids));
      await database.db.delete(database.schema.users).where(inArray(database.schema.users.id, ids));
      await pool.end();
    }
  });
});
