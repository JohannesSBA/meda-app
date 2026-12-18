import { expect, test } from "@playwright/test";
import { signInAs } from "./session";

test("sends signed-out visitors from the dashboard to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
});

test.describe("signed-in header", () => {
  test.beforeEach(async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila", email: "abebe@example.com" });
    await page.goto("/dashboard");
  });

  test("shows the name, search, notifications and account menu", async ({ page }) => {
    await expect(page).toHaveTitle("Dashboard · Meda");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Meda home" })).toBeVisible();
    await expect(header.getByRole("searchbox", { name: "Search events" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/notifications");
    await expect(header.getByRole("button", { name: "Open your account menu" })).toHaveText("AB");
  });

  test("search sends the words to the events page", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Search events" }).fill("5-a-side Bole");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/events\?q=5-a-side\+Bole$/);
  });

  test("the account menu opens, lists every page and closes with Escape", async ({ page }) => {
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
    await expect(page.getByText("abebe@example.com")).toBeVisible();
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
