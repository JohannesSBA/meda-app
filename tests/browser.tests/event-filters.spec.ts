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

    await page.getByRole("button", { name: "Filter events" }).click();
    const form = page.getByRole("form", { name: "Filter events" });
    await form.getByRole("combobox", { name: "Type" }).selectOption("running");
    await form.getByText("Free", { exact: true }).click();
    await form.getByRole("button", { name: "Show events" }).click();

    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}&when=&date=&price=free&kind=running$`));
    await expect(results).toHaveCount(1);
    await expect(results.first()).toContainText(`Free run ${word}`);
    const filters = page.getByRole("button", { name: "Filter events, 2 on" });
    await expect(filters).toBeVisible();

    // The map asks only for events that pass the same filters.
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    const pins = page.waitForResponse((response) => response.url().includes("/api/events/in-area"));
    await page.getByRole("navigation", { name: "Show events as" }).getByRole("link", { name: "Map" }).click();
    await expect(page).toHaveURL(/\/events\?view=map&kind=running&price=free$/);
    expect((await pins).url()).toMatch(/&kind=running&price=free$/);
    await expect(page.getByRole("button", { name: `Free run ${word}` })).toBeAttached();
    await expect(page.getByRole("button", { name: `Free game ${word}` })).toHaveCount(0);

    await filters.click();
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/\/events\?view=map$/);
    // The form shows the cleared filters too, so submitting it doesn't bring them back.
    await page.getByRole("button", { name: "Filter events", exact: true }).click();
    await expect(form.getByRole("combobox", { name: "Type" })).toHaveValue("");
    await expect(form.getByRole("radio", { name: "Any price" })).toBeChecked();
    await expect(page.getByRole("button", { name: `Free game ${word}` })).toBeAttached();
  });

  test("says when nothing matches and clears back to the search", async ({ page }) => {
    await page.goto(`/events?q=${word}&kind=Race&price=free`);
    await expect(page.getByRole("heading", { level: 2 })).toHaveText("Nothing like that right now");
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}$`));
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem")).toHaveCount(3);
  });

  test("one press on a chip filters by category, and another press shows everything again", async ({ page }) => {
    await page.goto(`/events?q=${word}`);
    const kinds = page.getByRole("navigation", { name: "Type" });
    await kinds.getByRole("link", { name: "Running" }).click();
    await expect(page).toHaveURL(new RegExp(`/events\\?q=${word}&kind=running$`));
    await expect(kinds.getByRole("link", { name: "Running" })).toHaveAttribute("aria-current", /./);
    await kinds.getByRole("link", { name: "All", exact: true }).click();
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem")).toHaveCount(3);
  });

  test("shows events in the picked city, remembers it, and goes back to all of Ethiopia", async ({ page }) => {
    await page.goto(`/events?q=${word}`);
    await page.getByRole("button", { name: /All of Ethiopia/ }).click();
    await page.getByRole("button", { name: "Harar" }).click();
    await expect(page.getByRole("heading", { level: 2, name: /^No upcoming events match/ })).toBeVisible();
    await page.goto(`/events?q=${word}`);
    await expect(page.getByRole("button", { name: "Events in Harar" })).toBeVisible();
    await page.getByRole("button", { name: "See all of Ethiopia" }).click();
    await expect(page.getByRole("region", { name: "Events" }).getByRole("listitem")).toHaveCount(3);
  });
});
