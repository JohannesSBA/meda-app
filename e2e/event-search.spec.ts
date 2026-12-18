import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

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
        Array.from({ length: 21 }, (_, index) => ({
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

  test("finds matching events from the header and pages through them", async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila", email: "abebe@example.com" });
    await page.goto("/dashboard");
    await page.getByRole("searchbox", { name: "Search events" }).fill(word);
    await page.keyboard.press("Enter");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Events matching “${word}”`);
    const results = page.getByRole("region", { name: "Events" }).getByRole("listitem");
    await expect(results).toHaveCount(20);
    await expect(results.first()).toContainText(`Pickup ${word} 01`);

    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}&page=2$`));
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText(`Pickup ${word} 21`);
  });

  test("works signed out, with a sign-in link in place of the account menu", async ({ page }) => {
    await page.goto(`/events?q=${word}`);

    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Events matching “${word}”`);
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem")).toHaveCount(20);
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth/sign-in?next=%2Fevents");
    await expect(page.getByRole("link", { name: /^Notifications/ })).toHaveCount(0);
  });

  test("a page past the end links back to the first page", async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila", email: "abebe@example.com" });
    await page.goto(`/events?q=${word}&page=5`);

    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Nothing on page 5");
    await page.getByRole("link", { name: "Back to the first page" }).click();
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem")).toHaveCount(20);
  });
});
