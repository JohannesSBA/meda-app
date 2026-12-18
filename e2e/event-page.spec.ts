import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

test.describe("event page", () => {
  const database = openTestDatabase();
  const word = `zz${randomUUID().slice(0, 8)}`;
  const host = `host-${word}`;
  let eventId = "";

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
    await database.db.insert(database.schema.userProfiles).values({ userId: host, name: "Tirunesh Dibaba" });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.db.delete(database.schema.userProfiles).where(eq(database.schema.userProfiles.userId, host));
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

  test("tells the host they're hosting", async ({ context, page }) => {
    await signInAs(context, { id: host, name: "Tirunesh Dibaba", email: "tirunesh@example.com" });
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
