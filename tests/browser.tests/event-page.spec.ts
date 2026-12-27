import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

test.describe("event page", () => {
  const database = openTestDatabase();
  const word = `zz${randomUUID().slice(0, 8)}`;
  const host = `host-${word}`;
  let eventId = "";
  let pastId = "";

  test.beforeAll(async () => {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title: `Friday ${word} 5-a-side`,
        kind: "5-a-side",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        startsAt: new Date(Date.UTC(2099, 0, 9, 15)),
        durationMinutes: 90,
        priceSantim: 15000,
        capacity: 10,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
    await addPeople(database.db, { ...person(host, "Tirunesh Dibaba"), createdAt: new Date(Date.UTC(2025, 10, 20)) }, `guest-${word}`);
    // An earlier event of theirs, with 4 guests checked in, for the host card (issue #84).
    const [past] = await database.db
      .insert(database.schema.events)
      .values({
        title: `Past ${word} run`,
        kind: "Run club",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.0105,
        longitude: 38.7613,
        startsAt: new Date(Date.UTC(2026, 0, 10, 5)),
        durationMinutes: 60,
        priceSantim: 0,
        capacity: 20,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    pastId = past.id;
    await database.db
      .insert(database.schema.bookings)
      .values({ eventId: pastId, userId: `guest-${word}`, spots: 4, status: "confirmed", checkedInAt: new Date(Date.UTC(2026, 0, 10, 5, 10)) });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(inArray(database.schema.events.id, [eventId, pastId]));
    await database.db.delete(database.schema.users).where(inArray(database.schema.users.id, [host, `guest-${word}`]));
    await database.close();
  });

  test("opens from search, signed out, with share metadata and a sign-in action", async ({ page }) => {
    await page.goto(`/events?q=${word}`);
    await page.getByRole("link", { name: `Friday ${word} 5-a-side` }).click();

    await expect(page).toHaveURL(new RegExp(`/events/${eventId}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Friday ${word} 5-a-side`);
    await expect(page.getByText("Tirunesh Dibaba")).toBeVisible();
    await expect(page.getByText("10 of 10 left")).toBeVisible();
    await expect(page).toHaveTitle(`Friday ${word} 5-a-side · Meda`);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", `Friday ${word} 5-a-side`);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /Fri, Jan 9, 6:00 PM EAT · Bole community pitch, Bole/);
    await expect(page.getByRole("link", { name: "Sign in to book" })).toBeVisible();
  });

  test("the host card opens the host's public profile, with their upcoming and past events", async ({ page }) => {
    await page.goto(`/events/${eventId}`);
    // Anywhere on the card, not only the name.
    await page.getByRole("region", { name: "Your host" }).click({ position: { x: 30, y: 180 } });

    await expect(page).toHaveURL(new RegExp(`/people/${host}$`));
    await expect(page).toHaveTitle("Tirunesh Dibaba · Meda");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tirunesh Dibaba");
    const hosted = page.getByRole("region", { name: "Events" }).getByRole("listitem");
    await expect(hosted).toHaveCount(1);
    await expect(hosted.first()).toContainText(`Friday ${word} 5-a-side`);

    await page.getByRole("link", { name: "Past", exact: true }).click();
    await expect(hosted.first()).toContainText(`Past ${word} run`);

    await page.goto("/people/nobody-here");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can't show this profile");
  });

  test("shows who hosts it and their record, in English and Amharic", async ({ context, page }) => {
    await page.goto(`/events/${eventId}`);
    const card = page.getByRole("region", { name: "Your host" });
    await expect(card).toContainText("Tirunesh Dibaba");
    await expect(card).toContainText("On Meda since November 2025");
    await expect(card.getByRole("definition").nth(0)).toHaveText("1");
    await expect(card.getByRole("definition").nth(1)).toHaveText("4");

    await context.addCookies([{ name: "meda_locale", value: "am", url: page.url() }]);
    await page.reload();
    await expect(page.getByRole("region", { name: "አዘጋጅዎ" })).toContainText("ያዘጋጃቸው ዝግጅቶች");
  });

  test("tells the host they're hosting", async ({ context, page }) => {
    await signInAs(context, { id: host, name: "Tirunesh Dibaba" });
    await page.goto(`/events/${eventId}`);
    await expect(page.getByText("You're hosting this event.")).toBeVisible();
  });

  test("shows not-found for an unknown or malformed event", async ({ page }) => {
    for (const id of ["00000000-0000-4000-8000-000000000000", "not-an-id"]) {
      await page.goto(`/events/${id}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that event");
    }
  });

  test("reads in Amharic for someone who chose it: dates, type, price and actions", async ({ baseURL, context, page }) => {
    await context.addCookies([{ name: "meda_locale", value: "am", url: baseURL! }]);
    await page.goto(`/events/${eventId}`);

    await expect(page.getByText("5 ለ 5")).toBeVisible();
    await expect(page.getByText("ከ10 10 ቀርተዋል")).toBeVisible();
    await expect(page.getByText("በአንድ ቦታ 150 ብር")).toBeVisible();
    await expect(page.getByRole("link", { name: "ቦታ ለመያዝ ይግቡ" })).toBeVisible();
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /ጃን 9, .* EAT · Bole community pitch, Bole/);
  });
});
