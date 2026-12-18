import { expect, test } from "@playwright/test";
import { signInAs } from "./session";

test("sends signed-out visitors from the profile to sign in", async ({ page }) => {
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("profile", () => {
  test.beforeEach(async ({ context }) => {
    await signInAs(context, { name: "Abebe Bikila", email: "abebe@example.com" });
  });

  test("shows the name, email and picture controls", async ({ page }) => {
    await page.goto("/profile");
    await expect(page).toHaveTitle("Your profile · Meda");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Abebe Bikila");
    await expect(page.getByRole("main").getByText("abebe@example.com")).toBeVisible();
    await expect(page.getByText("Choose a picture")).toBeVisible();
    await expect(page.getByRole("link", { name: /Settings/ })).toHaveAttribute("href", "/settings");
  });

  test("the account menu's View profile opens it", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open your account menu" }).click();
    await page.getByRole("link", { name: "View profile" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Abebe Bikila");
  });

  test("the old account address opens the profile", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/profile$/);
  });
});
