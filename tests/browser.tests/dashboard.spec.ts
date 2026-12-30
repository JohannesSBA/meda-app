import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { isPhone } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";

test("sends signed-out visitors from the dashboard to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fdashboard$/);
});

test.describe("signed-in header", () => {
  let email: string;
  test.beforeEach(async ({ context, page }) => {
    ({ email } = await signInAs(context, { name: "Abebe Bikila" }));
    await page.goto("/dashboard");
  });

  test("shows the name and notifications, with the main places one press away", async ({ page }) => {
    await expect(page).toHaveTitle("Dashboard · Meda");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Meda home" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/notifications");
    if (isPhone(page)) {
      // A phone's header stays small: the main places are in a bar at the bottom instead.
      await expect(header.getByRole("searchbox")).toHaveCount(0);
      const bar = page.getByRole("navigation", { name: "Main pages" });
      for (const [name, href] of [
        ["Explore", "/events"],
        ["My events", "/my-events"],
        ["Groups", "/my-groups"],
        ["Profile", "/profile"],
      ]) {
        await expect(bar.getByRole("link", { name })).toHaveAttribute("href", href);
      }
      await expect(bar.getByRole("link", { name: "Profile" })).toBeInViewport();
      await bar.getByRole("link", { name: "Groups" }).click();
      await expect(page).toHaveURL(/\/my-groups$/);
      await expect(bar.getByRole("link", { name: "Groups" })).toHaveAttribute("aria-current", "page");
      return;
    }
    await expect(header.getByRole("searchbox", { name: "Search events" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Open your account menu" })).toHaveText("AB");
  });

  test("search sends the words to the events page", async ({ page }) => {
    test.skip(isPhone(page), "On a phone the search is on Explore (event-search.spec.ts).");
    await page.getByRole("searchbox", { name: "Search events" }).fill("5-a-side Bole");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/events\?q=5-a-side\+Bole$/);
  });

  test("the account menu opens, lists every page and closes with Escape", async ({ page }) => {
    test.skip(isPhone(page), "On a phone the bottom bar and the profile replace the menu.");
    await page.getByRole("button", { name: "Open your account menu" }).click();
    const nav = page.getByRole("navigation", { name: "Your account" });
    for (const [name, href] of [
      ["Host an event", "/events/new"],
      ["Your events", "/my-events"],
      ["Your groups", "/my-groups"],
      ["View profile", "/profile"],
      ["Settings", "/settings"],
    ]) {
      await expect(nav.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
    await expect(page.getByRole("button", { name: "Open your account menu" })).toBeFocused();
  });

  test("keeps the dashboard out of frames and caches", async ({ page }) => {
    const response = await page.request.get("/dashboard");
    expect(response.headers()["x-frame-options"]).toBe("DENY");
    expect(response.headers()["cache-control"]).toContain("no-store");
  });
});

test.describe("dashboard content", () => {
  const database = openTestDatabase();
  const eventIds: string[] = [];
  const tag = randomUUID().slice(0, 8);

  async function addEvent(values: { title: string; startsAt: Date; organizerId: string }): Promise<string> {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        ...values,
        kind: "5-a-side",
        venue: "Bole community pitch",
        area: "Bole",
        latitude: 8.9935,
        longitude: 38.7861,
        durationMinutes: 90,
        priceSantim: 0,
        capacity: 8,
      })
      .returning({ id: database.schema.events.id });
    eventIds.push(row.id);
    return row.id;
  }

  test.afterAll(async () => {
    if (eventIds.length) await database.db.delete(database.schema.events).where(inArray(database.schema.events.id, eventIds));
    await database.close();
  });

  test("a new account sees empty states and ways to start", async ({ context, page }) => {
    await signInAs(context, { id: `new-${tag}`, name: "Tirunesh Dibaba" });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back, Tirunesh");
    await expect(page.getByText("Nothing booked yet")).toBeVisible();
    await expect(page.getByRole("link", { name: "Start a group" })).toHaveAttribute("href", "/my-groups");
    const shortcuts = page.getByRole("navigation", { name: "Shortcuts" });
    await expect(shortcuts.getByRole("link", { name: "Host an event" })).toHaveAttribute("href", "/events/new");
    await expect(shortcuts.getByRole("link", { name: "Find an event" })).toHaveAttribute("href", "/events");
  });

  test("shows my booked and hosted events, and events I could book", async ({ context, page }) => {
    const me = `dash-${tag}`;
    const soon = new Date(Date.now() + 10 * 60_000);
    const hosted = await addEvent({ title: `Dash ${tag} hosting`, startsAt: soon, organizerId: me });
    const booked = await addEvent({ title: `Dash ${tag} booked`, startsAt: new Date(soon.getTime() + 60_000), organizerId: "someone-else" });
    await addEvent({ title: `Dash ${tag} open`, startsAt: new Date(Date.now() + 5 * 60_000), organizerId: "someone-else" });
    await addPeople(database.db, me);
    const [booking] = await database.db
      .insert(database.schema.bookings)
      .values({ eventId: booked, userId: me, spots: 2, status: "confirmed" })
      .returning({ id: database.schema.bookings.id });

    await signInAs(context, { id: me, name: "Haile Gebrselassie" });
    await page.goto("/dashboard");

    // The soonest one leads the page; the rest follow it.
    const next = page.getByRole("region", { name: `Dash ${tag} hosting` });
    await expect(next.getByRole("heading", { level: 1 })).toHaveText(`Dash ${tag} hosting`);
    await expect(next.getByRole("link", { name: "Manage event" })).toHaveAttribute("href", `/events/${hosted}/manage`);
    const later = page.getByRole("region", { name: "Also coming up" });
    await expect(later.getByRole("link", { name: `Dash ${tag} booked` })).toHaveAttribute("href", `/tickets/${booking.id}`);
    await expect(later.getByText("2 spots")).toBeVisible();

    const happening = page.getByRole("region", { name: "Happening soon" });
    await expect(happening.getByRole("link", { name: `Dash ${tag} open` })).toBeVisible();
    await expect(happening.getByText(`Dash ${tag} hosting`)).toHaveCount(0);
    await expect(happening.getByText(`Dash ${tag} booked`)).toHaveCount(0);
  });
});
