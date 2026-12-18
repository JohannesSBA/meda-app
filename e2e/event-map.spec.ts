import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "./database";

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
    await page.locator(".leaflet-popup").getByRole("link", { name: "Open event" }).click();
    await expect(page).toHaveURL(new RegExp(`/events/${eventId}$`));
  });
});
