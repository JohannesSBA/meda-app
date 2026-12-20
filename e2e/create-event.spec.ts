import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

test("sends signed-out visitors from Host an event to sign in", async ({ page }) => {
  await page.goto("/events/new");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("host an event", () => {
  const database = openTestDatabase();
  const host = `host-${randomUUID()}`;

  test.afterAll(async () => {
    await database.db.delete(database.schema.events).where(eq(database.schema.events.organizerId, host));
    await database.db.delete(database.schema.userProfiles).where(eq(database.schema.userProfiles.userId, host));
    await database.db.delete(database.schema.hostPayoutAccounts).where(eq(database.schema.hostPayoutAccounts.userId, host));
    await database.close();
  });

  test("publishes an event from the account menu and opens its page", async ({ context, page }) => {
    const title = `Friday ${randomUUID().slice(0, 8)} 7-a-side`;
    await signInAs(context, { id: host, name: "Haile Gebrselassie", email: "haile@example.com" });
    // Tests never reach the network: map tiles come back empty.
    const tileReferrers: (string | undefined)[] = [];
    await context.route(/tile\.openstreetmap\.org/, (route) => {
      tileReferrers.push(route.request().headers().referer);
      return route.fulfill({ status: 204 });
    });
    await page.goto("/my-events");
    await page.getByRole("button", { name: "Open your account menu" }).click();
    await page.getByRole("navigation", { name: "Your account" }).getByRole("link", { name: "Host an event" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Host an event");

    // Submitting empty explains what's missing, beside each field.
    await page.getByRole("button", { name: "Publish event" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Fix the highlighted fields" })).toBeVisible();
    await expect(page.getByText("Drop a pin on the map so people can find the venue.")).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill(title);
    await page.getByLabel("Type", { exact: true }).selectOption("7-a-side");
    await page.getByLabel("Venue", { exact: true }).fill("Kazanchis turf");
    await page.getByLabel("Area", { exact: true }).fill("Kazanchis");
    // The map loads Leaflet; tapping it drops the pin.
    await page.getByRole("application", { name: /tap to place/ }).click({ position: { x: 120, y: 120 } });
    await expect(page.getByText(/^Pinned at /)).toBeVisible();
    // This screen's own policy is no-referrer, but tiles still send the site's origin, which a
    // domain-restricted tile key (Geoapify, #62) needs.
    expect(tileReferrers.length).toBeGreaterThan(0);
    expect(new Set(tileReferrers)).toEqual(new Set([`${new URL(page.url()).origin}/`]));
    await page.getByLabel("Date", { exact: true }).fill("2099-03-07");
    await page.getByLabel("Start time (EAT)", { exact: true }).fill("18:00");
    await page.getByLabel("Length", { exact: true }).selectOption("60");
    await page.getByLabel("Price per spot (ETB)", { exact: true }).fill("200");
    await page.getByLabel("Spots", { exact: true }).fill("60");
    await page.getByRole("button", { name: "Publish event" }).click();

    // Paid tickets need the host terms first (issue #87): accepted in Settings.
    await expect(page.getByText(/To sell tickets, accept Meda's host terms/)).toBeVisible();
    const settings = await context.newPage();
    await settings.goto("/settings");
    await expect(settings.getByRole("link", { name: "Read the host terms" })).toHaveAttribute("href", "/terms#host-terms");
    await settings.getByRole("button", { name: "I accept the host terms" }).click();
    await expect(settings.getByText(/^You accepted the host terms on /)).toBeVisible();
    await settings.close();

    // Then a payout account in the host's name (issue #83).
    await page.getByRole("button", { name: "Publish event" }).click();
    await expect(page.getByText(/To sell tickets, add the bank account/)).toBeVisible();
    await database.db.insert(database.schema.hostPayoutAccounts).values({
      userId: host,
      chapaSubaccountId: `sub-${host}`,
      bankCode: "946",
      bankName: "Commercial Bank of Ethiopia",
      accountName: "HAILE GEBRSELASSIE",
      accountLast4: "4321",
    });
    // A new host sells at most 50 spots at a time.
    await page.getByRole("button", { name: "Publish event" }).click();
    await expect(page.getByText("New hosts can sell up to 50 spots at a time. You have 50 left, so lower the spots.")).toBeVisible();
    await page.getByLabel("Spots", { exact: true }).fill("14");
    await page.getByRole("button", { name: "Publish event" }).click();

    await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText("Sat, Mar 7, 6:00 – 7:00 PM EAT")).toBeVisible();
    await expect(page.getByText("200 ETB a spot")).toBeVisible();
    await expect(page.getByText("14 of 14 left")).toBeVisible();
    await expect(page.getByRole("main").getByText("Haile Gebrselassie")).toBeVisible();
    await expect(page.getByText("You're hosting this event.")).toBeVisible();
  });
});
