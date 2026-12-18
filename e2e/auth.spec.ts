import { expect, test } from "@playwright/test";
import { signInAs } from "./session";

// These flows stop before any call to Neon Auth, so they run offline with the
// placeholder auth settings from playwright.config.ts.
test.describe("accounts", () => {
  test("the landing page links to sign in", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  test("sends signed-out visitors from the old account address to sign in", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fprofile$/);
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

test.describe("email codes and password reset", () => {
  test("sends visitors who never signed up from the code screen to sign-up", async ({ page }) => {
    await page.goto("/auth/verify-email");
    await expect(page).toHaveURL(/\/auth\/sign-up$/);
  });

  test("sends visitors who never asked for a reset code back to the start", async ({ page }) => {
    await page.goto("/auth/reset-password");
    await expect(page).toHaveURL(/\/auth\/forgot-password$/);
  });

  test("links from sign in to password reset and back", async ({ page }) => {
    await page.goto("/auth/sign-in");
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reset your password");
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  });

  test("checks the email before sending a reset code", async ({ page }) => {
    await page.goto("/auth/forgot-password");
    await page.getByLabel("Email").fill("abebe.example.com");
    await page.getByRole("button", { name: "Send code" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a valid email address.");
    await expect(page.getByLabel("Email")).toHaveValue("abebe.example.com");
  });

  test("confirms a changed password on the sign-in screen", async ({ page }) => {
    await page.goto("/auth/sign-in?password=changed");
    await expect(page.getByRole("main").getByRole("status")).toHaveText(
      "Your password has been changed. Sign in with the new one.",
    );
  });

  test("keeps the account screens out of frames and caches", async ({ request }) => {
    const response = await request.get("/auth/sign-in");
    expect(response.headers()["x-frame-options"]).toBe("DENY");
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers()["cache-control"]).toContain("no-store");
  });
});

test.describe("staying signed in", () => {
  test.beforeEach(async ({ context }) => {
    await signInAs(context, { name: "Abebe Bikila", email: "abebe@example.com" });
  });

  for (const path of ["/", "/auth/sign-in", "/auth/sign-up", "/auth/forgot-password"]) {
    test(`skips ${path} for someone already signed in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("button", { name: "Open your account menu" })).toBeVisible();
    });
  }
});

test.describe("returning after sign-in", () => {
  test("remembers the page a signed-out visitor was trying to open", async ({ context, page }) => {
    await page.goto("/my-events?page=2");
    await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fmy-events%3Fpage%3D2$/);
    const cookie = (await context.cookies()).find((entry) => entry.name === "meda-return-to");
    expect(cookie && decodeURIComponent(cookie.value)).toBe("/my-events?page=2");
    expect(cookie?.httpOnly).toBe(true);
  });

  test("the header's Sign in keeps the page's search", async ({ page }) => {
    await page.goto("/events?q=bole");
    await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fevents%3Fq%3Dbole$/);
  });

  test("keeps the return path when switching to sign-up, and never takes another site", async ({ context, page }) => {
    await page.goto("/auth/sign-up?next=https%3A%2F%2Fevil.example%2F");
    expect((await context.cookies()).find((entry) => entry.name === "meda-return-to")).toBeUndefined();

    await page.goto("/auth/sign-in?next=%2Fevents%2Fnew");
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-up/);
    const cookie = (await context.cookies()).find((entry) => entry.name === "meda-return-to");
    expect(cookie && decodeURIComponent(cookie.value)).toBe("/events/new");
  });
});
