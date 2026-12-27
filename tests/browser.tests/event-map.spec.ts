import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "@/tests/support/browser/database";

test.describe("events on the map", () => {
  const database = openTestDatabase();
  const title = `Map ${randomUUID().slice(0, 8)} 5-a-side`;
  let eventId = "";

  test.beforeAll(async () => {
    // Right at the map's default centre (Addis Ababa), so it's on screen without moving the map.
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title,
        kind: "5-a-side",
        venue: "Meskel Square pitch",
        area: "Kirkos",
        latitude: 9.0108,
        longitude: 38.7613,
        startsAt: new Date(Date.UTC(2099, 0, 9, 15)),
        durationMinutes: 90,
        priceSantim: 0,
        capacity: 10,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.close();
  });

  test("switches from the list to the map, shows the pin and opens the event", async ({ context, page }) => {
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await page.goto("/events");
    await page.getByRole("navigation", { name: "Show events as" }).getByRole("link", { name: "Map" }).click();

    await expect(page).toHaveURL(/\/events\?view=map$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Events on the map");
    await expect(page.getByText(/events? here\.$/)).toBeVisible();

    // Pins are buttons named after their event. Open ours by keyboard: tests running in parallel
    // put their own pins at the same spot, and one may lie on top of ours.
    await page.getByRole("button", { name: title }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(title)).toBeVisible();

    // Moving the map reloads the area; the card being read stays open (and its pin stays).
    const reloaded = page.waitForResponse((response) => response.url().includes("/api/events/in-area"));
    await page.getByRole("button", { name: "Zoom in" }).click();
    await reloaded;
    await expect(page.locator(".leaflet-popup").getByText(title)).toBeVisible();
    await page.locator(".leaflet-popup").getByRole("link", { name: "Open event" }).click();
    await expect(page).toHaveURL(new RegExp(`/events/${eventId}$`));
  });

  test("keeps the map where it was when the language changes", async ({ context, page }) => {
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    await page.goto("/events?view=map");
    await page.getByRole("button", { name: title }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".leaflet-popup").getByText(title)).toBeVisible();

    await page.getByRole("button", { name: "Switch language to አማርኛ" }).click();
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Events on the map");
    // The map wasn't rebuilt: the card the reader opened is still open.
    await expect(page.locator(".leaflet-popup").getByText(title)).toBeVisible();

    // Pins kept across a reload still build their card in the language chosen since.
    await page.locator(".leaflet-popup-close-button").click();
    await expect(page.locator(".leaflet-popup")).toHaveCount(0);
    const reloaded = page.waitForResponse((response) => response.url().includes("/api/events/in-area"));
    await page.getByRole("button", { name: "Zoom in" }).click();
    await reloaded;
    await page.getByRole("button", { name: "ቋንቋውን ወደ English ቀይር" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Events on the map");
    await page.getByRole("button", { name: title }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".leaflet-popup").getByRole("link", { name: "Open event" })).toBeVisible();
  });

  test("stops loading pins when zoomed out too far, even with a request still on its way", async ({ context, page }) => {
    await context.route(/tile\.openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
    // Hold the area requests, so zooming out happens while one is still pending.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await context.route(/\/api\/events\/in-area/, async (route) => {
      await held;
      await route.continue().catch(() => {});
    });
    await page.goto("/events?view=map");
    // Zoom out until the map says it's too wide. Leaflet ignores a click while a zoom is still
    // animating, so keep clicking rather than counting clicks.
    const tooWide = page.getByText("Zoom in to see events.");
    await expect(async () => {
      await page.getByRole("button", { name: "Zoom out" }).click();
      await expect(tooWide).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    release();
    // The stale answer must not draw pins or replace the message.
    await page.waitForTimeout(500);
    await expect(tooWide).toBeVisible();
    await expect(page.getByRole("button", { name: title })).toHaveCount(0);
  });
});
