import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/** Checking in, and showing a ticket, with the network off (MED-91). */
test.describe("without internet", () => {
  const database = openTestDatabase();
  const host = `host-${randomUUID()}`;
  const guests = { listed: `guest-${randomUUID()}`, late: `guest-${randomUUID()}` };
  let eventId = "";
  let listedBooking = "";

  test.beforeEach(async () => {
    const { events } = database.schema;
    await addPeople(database.db, person(guests.listed, "Haile Gebrselassie"), person(guests.late, "Derartu Tulu"));
    const [event] = await database.db
      .insert(events)
      .values({
        title: `Offline ${randomUUID().slice(0, 8)} game`,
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
      .returning({ id: events.id });
    eventId = event.id;
    listedBooking = await book(guests.listed, 2);
  });

  test.afterAll(async () => {
    const { events, users } = database.schema;
    await database.db.delete(events).where(eq(events.organizerId, host));
    await database.db.delete(users).where(inArray(users.id, [host, ...Object.values(guests)]));
    await database.close();
  });

  async function book(userId: string, spots: number): Promise<string> {
    const { bookings } = database.schema;
    const [booking] = await database.db.insert(bookings).values({ eventId, userId, spots, status: "confirmed" }).returning({ id: bookings.id });
    return booking.id;
  }

  async function openDesk(context: BrowserContext): Promise<Page> {
    await signInAs(context, { id: host, name: "Host" });
    const page = await context.newPage();
    await page.goto(`/events/${eventId}/check-in`);
    await expect(page.getByText(/^Works without internet/)).toBeVisible({ timeout: 15_000 });
    return page;
  }

  const typeCode = async (page: Page, code: string) => {
    await page.getByRole("textbox", { name: "Ticket code" }).fill(code);
    await page.getByRole("button", { name: "Check in", exact: true }).click();
  };

  test("a guest's ticket still opens, and the host lets them in, also after reloading", async ({ browser, context, page }) => {
    await signInAs(context, { id: guests.listed, name: "Haile Gebrselassie" });
    await page.goto(`/tickets/${listedBooking}`);
    const code = (await page.locator("code").textContent()) ?? "";
    await expect(page.getByText("Saved on this device. It opens without internet too.")).toBeVisible({ timeout: 15_000 });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText("No internet. This is the ticket as this device saved it.")).toBeVisible();
    await expect(page.locator("code")).toHaveText(code);
    await expect(page.getByRole("img", { name: /QR code for your ticket/ })).toBeVisible();

    const door = await browser.newContext();
    const desk = await openDesk(door);
    // Booked after this phone saved its list.
    const lateBooking = await book(guests.late, 1);
    const phone = await browser.newContext();
    await signInAs(phone, { id: guests.late, name: "Derartu Tulu" });
    const latePage = await phone.newPage();
    await latePage.goto(`/tickets/${lateBooking}`);
    const lateCode = (await latePage.locator("code").textContent()) ?? "";
    await phone.close();

    await door.setOffline(true);
    await expect(desk.getByText("No internet", { exact: true })).toBeVisible();
    await typeCode(desk, code);
    await expect(toast(desk, "Haile Gebrselassie is in · 2 spots")).toBeVisible();
    await expect(desk.getByText("1 arrival not sent yet")).toBeVisible();

    await desk.reload();
    await expect(desk).toHaveURL(/\/offline\?for=/);
    await expect(desk.getByText("2 of 2 spots checked in")).toBeVisible();
    await typeCode(desk, code);
    await expect(toast(desk, /^Haile Gebrselassie was already checked in at/)).toBeVisible();

    await typeCode(desk, lateCode);
    await expect(desk.getByText("Can't confirm this ticket. Booked late?")).toBeVisible();
    await desk.getByRole("button", { name: "Let them in", exact: true }).click();
    await expect(desk.getByText("2 arrivals not sent yet")).toBeVisible();

    await door.setOffline(false);
    await expect(desk.getByText("Every arrival is sent.")).toBeVisible();
    // Known by now, without the live list.
    await door.setOffline(true);
    await typeCode(desk, lateCode);
    await expect(toast(desk, /^Derartu Tulu was already checked in at/)).toBeVisible();
    await door.setOffline(false);
    await desk.getByRole("link", { name: "Open the live page" }).click();
    await expect(desk).toHaveURL(new RegExp(`/events/${eventId}/check-in`));
    await expect(desk.getByText("3 of 3 spots checked in")).toBeVisible();
    await expect(desk.getByRole("heading", { name: "Check these entries" })).toHaveCount(0);
    await door.close();
  });

  test("the saved list also opens while Meda is down", async ({ context }) => {
    const page = await openDesk(context);
    await context.route(`**/events/${eventId}/check-in`, (route) => route.fulfill({ status: 502, body: "Bad gateway" }));
    await page.reload();
    await expect(page).toHaveURL(/\/offline\?for=/);
    await expect(page.getByRole("button", { name: "Check in Haile Gebrselassie" })).toBeVisible();
  });

  test("a ticket used at two doors is listed once both are back online", async ({ browser }) => {
    const [first, second] = [await browser.newContext(), await browser.newContext()];
    const [one, two] = [await openDesk(first), await openDesk(second)];
    await Promise.all([first.setOffline(true), second.setOffline(true)]);
    for (const page of [one, two]) {
      await page.getByRole("button", { name: "Check in Haile Gebrselassie" }).click();
      await expect(page.getByText("1 arrival not sent yet")).toBeVisible();
    }
    await first.setOffline(false);
    await expect(one.getByText("Every arrival is sent.")).toBeVisible();
    await second.setOffline(false);
    await expect(two.getByText("Every arrival is sent.")).toBeVisible();
    await expect(two.getByRole("heading", { name: "Check these entries" })).toBeVisible();
    await expect(two.getByText(/^The ticket was already used at/)).toBeVisible();
    await expect(two.getByText("2 of 2 spots checked in")).toBeVisible();
    await Promise.all([first.close(), second.close()]);
  });

  test("signing out takes the guest list off the device", async ({ context }) => {
    const page = await openDesk(context);
    const lists = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("meda.")).length);
    expect(await lists()).toBe(1);
    await page.getByRole("button", { name: "Open your account menu" }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).not.toHaveURL(/check-in/);
    expect(await lists()).toBe(0);
  });
});
