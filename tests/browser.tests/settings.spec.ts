import { expect, test } from "@playwright/test";
import { openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";

test("sends signed-out visitors from settings to sign in", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("settings", () => {
  let email: string;
  test.beforeEach(async ({ context, page }) => {
    ({ email } = await signInAs(context, { name: "Abebe Bikila" }));
    await page.goto("/settings");
  });

  test("shows each setting, filled in", async ({ page }) => {
    await expect(page).toHaveTitle("Settings · Meda");
    // Each part says how it stands before it's opened.
    await expect(page.getByRole("region", { name: "Name", exact: true })).toContainText("Abebe Bikila");
    await expect(page.getByRole("region", { name: "Email", exact: true })).toContainText(email);
    await expect(page.getByRole("button", { name: "Change password" })).toBeHidden();

    await openSection(page, "Name");
    await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("Abebe Bikila");
    await openSection(page, "Password");
    await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();
    await openSection(page, "Delete your account");
    await expect(page.getByRole("button", { name: "Delete my account" })).toBeVisible();
    // Deleting refunds upcoming paid bookings (issue #88), and the page says so before you do it.
    await expect(page.getByText("Bookings for events that haven't started are cancelled first, and paid ones are refunded")).toBeVisible();
  });

  test("won't delete the account until the box is ticked", async ({ page }) => {
    await openSection(page, "Delete your account");
    await page.getByLabel("Your password", { exact: true }).fill("secret-password");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByRole("checkbox")).toHaveAccessibleDescription("Tick the box to confirm you want to delete your account.");
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("explains a new password that's too short", async ({ page }) => {
    await openSection(page, "Password");
    await page.getByLabel("Current password", { exact: true }).fill("old-secret");
    await page.getByLabel("New password", { exact: true }).fill("short");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByLabel("New password", { exact: true })).toHaveAccessibleDescription(/Use at least 8 characters for your password\./);
  });

  test("a password can be shown and hidden again", async ({ page }) => {
    const password = await openSection(page, "Password");
    const field = password.getByLabel("Current password", { exact: true });
    await field.fill("old-secret");
    await expect(field).toHaveAttribute("type", "password");
    await password.getByRole("button", { name: "Show password" }).first().click();
    await expect(field).toHaveAttribute("type", "text");
    await password.getByRole("button", { name: "Show password" }).first().click();
    await expect(field).toHaveAttribute("type", "password");
  });
});
