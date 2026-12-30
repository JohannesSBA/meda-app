import { expect, test } from "@playwright/test";
import { signInAs } from "@/tests/support/browser/session";
import { latestToast } from "@/tests/support/browser/toasts";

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
    await page.getByLabel("Password", { exact: true }).fill("marathon1960");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByLabel("Email")).toHaveAccessibleDescription("Enter a valid email address.");
    await expect(page.getByLabel("Your name")).toHaveValue("Abebe Bikila");
    await expect(page.getByLabel("Email")).toHaveValue("abebe.example.com");
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  });

  test("asks for a longer password before creating an account", async ({ page }) => {
    await page.goto("/auth/sign-up");
    await page.getByLabel("Your name").fill("Abebe Bikila");
    await page.getByLabel("Email").fill("abebe@example.com");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.keyboard.press("Enter");

    // A mistake in one field stays beside that field (issue #102).
    await expect(page.getByLabel("Password", { exact: true })).toHaveAccessibleDescription(/Use at least 8 characters for your password\./);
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

    await expect(page.getByLabel("Email")).toHaveAccessibleDescription("Enter a valid email address.");
    await expect(page.getByLabel("Email")).toHaveValue("abebe.example.com");
  });

  test("confirms a changed password on the sign-in screen", async ({ page }) => {
    await page.goto("/auth/sign-in?password=changed");
    await expect(latestToast(page)).toHaveText(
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
    await signInAs(context, { name: "Abebe Bikila" });
  });

  for (const path of ["/", "/auth/sign-in", "/auth/sign-up", "/auth/forgot-password"]) {
    test(`skips ${path} for someone already signed in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("link", { name: /^Notifications/ })).toBeVisible();
    });
  }
});

test.describe("returning after sign-in", () => {
  test("sends a signed-out visitor to sign in with the page they were trying to open", async ({ page }) => {
    await page.goto("/my-events?page=2");
    await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fmy-events%3Fpage%3D2$/);
  });

  test("the header's Sign in keeps the page's search", async ({ page }) => {
    await page.goto("/events?q=bole");
    await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fevents%3Fq%3Dbole$/);
  });

  test("keeps the return path between the auth screens, and never another site", async ({ page }) => {
    await page.goto("/auth/sign-in?next=%2Fevents%2Fnew");
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-up\?next=%2Fevents%2Fnew$/);
    await page.getByRole("link", { name: "Sign in" }).click();
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await expect(page).toHaveURL(/\/auth\/forgot-password\?next=%2Fevents%2Fnew$/);

    await page.goto("/auth/sign-in?next=https%3A%2F%2Fevil.example%2F");
    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-up$/);
  });
});
