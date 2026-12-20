import { expect, test } from "@playwright/test";
import { signInAs } from "./session";

// These checks stop before any call to Neon Auth, so they run offline.
test("sends signed-out visitors from settings to sign in", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("settings", () => {
  test.beforeEach(async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila", email: "abebe@example.com" });
    await page.goto("/settings");
  });

  test("shows each setting, filled in", async ({ page }) => {
    await expect(page).toHaveTitle("Settings · Meda");
    await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("Abebe Bikila");
    await expect(page.getByRole("main").getByText("abebe@example.com")).toBeVisible();
    await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
    // Deleting refunds upcoming paid bookings (issue #88), and the page says so before you do it.
    await expect(page.getByText("Bookings for events that haven't started are cancelled first, and paid ones are refunded")).toBeVisible();
  });

  test("won't delete the account until the box is ticked", async ({ page }) => {
    await page.getByLabel("Your password").fill("secret-password");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Tick the box to confirm you want to delete your account.");
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("explains a new password that's too short", async ({ page }) => {
    await page.getByLabel("Current password").fill("old-secret");
    await page.getByLabel("New password").fill("short");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Use at least 8 characters for your password.");
  });
});
