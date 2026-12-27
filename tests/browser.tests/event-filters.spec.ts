import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { openTestDatabase } from "@/tests/support/browser/database";

test.describe("event filters", () => {
  // A word only this test's events contain, so parallel tests sharing the database don't collide.
  const word = `zf${randomUUID().slice(0, 8)}`;
  const database = openTestDatabase();
  let ids: string[] = [];

  test.beforeAll(async () => {
    const base = {
      venue: "Meskel Square",
      area: "Kirkos",
      latitude: 9.0108,
      longitude: 38.7613,
      startsAt: new Date(Date.UTC(2099, 0, 10, 4)),
      durationMinutes: 90,
      capacity: 10,
    };
    const rows = await database.db
      .insert(database.schema.events)
      .values([
        { ...base, title: `Free run ${word}`, kind: "Group run", priceSantim: 0 },
        { ...base, title: `Paid run ${word}`, kind: "Race", priceSantim: 50000 },
        { ...base, title: `Free game ${word}`, kind: "5-a-side", priceSantim: 0 },
      ])
      .returning({ id: database.schema.events.id });
    ids = rows.map((row) => row.id);
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(inArray(database.schema.events.id, ids));
    await database.close();
  });

  test("narrows the list, keeps the filters on the map and clears them", async ({ context, page }) => {
    await page.goto(`/events?q=${word}`);
    const results = page.getByRole("region", { name: "Events" }).getByRole("listitem");
    await expect(results).toHaveCount(3);

    const form = page.getByRole("form", { name: "Filter events" });
    await form.getByRole("combobox", { name: "Type" }).selectOption("running");
    await form.getByRole("combobox", { name: "Price" }).selectOption("free");
    await form.getByRole("button", { name: "Show events" }).click();

    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}&kind=running&when=&date=&price=free$`));
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText(`Free run ${word}`);
    await expect(form.getByRole("combobox", { name: "Price" })).toHaveValue("free");

    // The map asks only for events that pass the same filters.
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    const pins = page.waitForResponse((response) => response.url().includes("/api/events/in-area"));
    await page.getByRole("navigation", { name: "Show events as" }).getByRole("link", { name: "Map" }).click();
    await expect(page).toHaveURL(/\/events\?view=map&kind=running&price=free$/);
    expect((await pins).url()).toMatch(/&kind=running&price=free$/);
    await expect(page.getByRole("button", { name: `Free run ${word}` })).toBeAttached();
    await expect(page.getByRole("button", { name: `Free game ${word}` })).toHaveCount(0);

    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/events\?view=map$/);
    // The form shows the cleared filters too, so submitting it doesn't bring them back.
    await expect(form.getByRole("combobox", { name: "Type" })).toHaveValue("");
    await expect(form.getByRole("combobox", { name: "Price" })).toHaveValue("");
    await expect(page.getByRole("button", { name: `Free game ${word}` })).toBeAttached();
  });

  test("says when nothing matches and clears back to the search", async ({ page }) => {
    await page.goto(`/events?q=${word}&kind=Race&price=free`);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("No upcoming events match these filters");
    // The form and the empty result both offer it; the empty result is the second.
    await page.getByRole("link", { name: "Clear filters" }).last().click();
    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}$`));
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem")).toHaveCount(3);
  });
});
