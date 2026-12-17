import { expect, test } from "@playwright/test";

// These flows stop before any call to Neon Auth, so they run offline with the
// placeholder auth settings from playwright.config.ts.
test.describe("accounts", () => {
  test("the landing page links to sign in", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  test("sends signed-out visitors from their account to sign in", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/auth\/sign-in$/);
  });

  test("moves between sign in and create account", async ({ page }) => {
    await page.goto("/auth/sign-in");
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create your account");
    await page.getByRole("link", { name: "Sign in" }).last().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  test("explains a mistyped email and keeps what was typed", async ({ page }) => {
    await page.goto("/auth/sign-up");
    await page.getByLabel("Your name").fill("Abebe Bikila");
    await page.getByLabel("Email").fill("abebe.example.com");
    await page.getByLabel("Password").fill("marathon1960");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a valid email address.");
    await expect(page.getByLabel("Your name")).toHaveValue("Abebe Bikila");
    await expect(page.getByLabel("Email")).toHaveValue("abebe.example.com");
    await expect(page.getByLabel("Password")).toHaveValue("");
  });

  test("asks for a longer password before creating an account", async ({ page }) => {
    await page.goto("/auth/sign-up");
    await page.getByLabel("Your name").fill("Abebe Bikila");
    await page.getByLabel("Email").fill("abebe@example.com");
    await page.getByLabel("Password").fill("short");
    await page.keyboard.press("Enter");

    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Use at least 8 characters for your password.");
  });
});
