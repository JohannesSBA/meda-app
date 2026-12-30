import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

test.describe("event search", () => {
  // A word only this test's events contain, so parallel tests sharing the database don't collide.
  const word = `zz${randomUUID().slice(0, 8)}`;
  const database = openTestDatabase();
  let ids: string[] = [];

  test.beforeAll(async () => {
    const starts = Date.UTC(2099, 0, 10, 13);
    const rows = await database.db
      .insert(database.schema.events)
      .values(
        Array.from({ length: 53 }, (_, index) => ({
          title: `Pickup ${word} ${String(index + 1).padStart(2, "0")}`,
          kind: "Pickup game",
          venue: "Bole community pitch",
          area: "Bole",
          latitude: 8.9935,
          longitude: 38.7861,
          startsAt: new Date(starts + index * 60 * 60 * 1000),
          durationMinutes: 90,
          priceSantim: 15000,
          capacity: 10,
        })),
      )
      .returning({ id: database.schema.events.id });
    ids = rows.map((row) => row.id);
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(inArray(database.schema.events.id, ids));
    await database.close();
  });

  test("finds matching events and loads more while scrolling", async ({ context, isMobile, page }) => {
    await signInAs(context, { name: "Abebe Bikila" });
    // On a wide screen the search is in the header on every page; on a phone it's on Explore, one press away.
    await page.goto("/dashboard");
    if (isMobile) await page.getByRole("navigation", { name: "Main pages" }).getByRole("link", { name: "Explore" }).click();
    await page.getByRole("searchbox", { name: "Search events" }).fill(word);
    await page.keyboard.press("Enter");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Events matching “${word}”`);
    const results = page.getByRole("region", { name: "Events" }).getByRole("listitem");
    await expect(results.first()).toContainText(`Pickup ${word} 01`);
    // Three batches; the address stays the search's own.
    await expect(async () => {
      await results.last().scrollIntoViewIfNeeded();
      await expect(results).toHaveCount(53, { timeout: 500 });
    }).toPass();
    await expect(results.last()).toContainText(`Pickup ${word} 53`);
    await expect(page.getByRole("link", { name: "Show more events" })).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}$`));

    // The picture, not the title, opens the event; going back keeps the place in the list.
    await results.last().click({ position: { x: 40, y: 40 } });
    await expect(page).toHaveURL(new RegExp(`/events/${ids[52]}$`));
    await page.goBack();
    await expect(results).toHaveCount(53);
    await expect(results.last()).toBeInViewport();
  });

  test("works signed out, with a sign-in link in place of the account menu", async ({ page }) => {
    await page.goto(`/events?q=${word}`);

    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Events matching “${word}”`);
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth/sign-in?next=%2Fevents");
    await expect(page.getByRole("link", { name: /^Notifications/ })).toHaveCount(0);
  });

  test("a link past the last event leads back to the first", async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila" });
    await page.goto(`/events?q=${word}&after=2199-01-01T00:00:00.000Z_${randomUUID()}`);

    await expect(page.getByRole("heading", { level: 2 })).toHaveText("No more events");
    await page.getByRole("link", { name: "Start from the first event" }).click();
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem").first()).toContainText(`Pickup ${word} 01`);
  });
});
