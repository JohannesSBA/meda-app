import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { openTestDatabase } from "@/tests/support/browser/database";
import { isPhone } from "@/tests/support/browser/menu-sections";
import { data } from "@/tests/support/browser/tiny-png";
import { signInAs } from "@/tests/support/browser/session";

test("sends signed-out visitors from the profile to sign in", async ({ page }) => {
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});

test.describe("profile", () => {
  let email: string;
  test.beforeEach(async ({ context }) => {
    ({ email } = await signInAs(context, { name: "Abebe Bikila" }));
  });

  test("leads with the person, and leaves the account details to settings", async ({ page }) => {
    await page.goto("/profile");
    await expect(page).toHaveTitle("Your profile · Meda");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Abebe Bikila");
    await expect(page.getByRole("main").getByText(email)).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Coming up" })).toBeVisible();
    // Someone who never hosted sees no figures about guests.
    await expect(page.getByText("Events joined")).toBeVisible();
    await expect(page.getByText(/checked in/i)).toHaveCount(0);

    await page.getByRole("button", { name: "Change your picture" }).click();
    await expect(page.getByText("Choose a picture")).toBeVisible();
  });

  test("the Settings link opens settings", async ({ page }) => {
    await page.goto("/profile");
    await page.getByRole("main").getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  });

  test("opens from the account menu, or the bottom bar on a phone", async ({ page }) => {
    await page.goto("/dashboard");
    if (isPhone(page)) {
      await page.getByRole("navigation", { name: "Main pages" }).getByRole("link", { name: "Profile" }).click();
    } else {
      await page.getByRole("button", { name: "Open your account menu" }).click();
      await page.getByRole("link", { name: "View profile" }).click();
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Abebe Bikila");
  });

  test("the old account address opens the profile", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/profile$/);
  });
});

test.describe("with an uploaded picture", () => {
  // A person only this worker uses, so parallel tests sharing the database don't collide.
  const userId = `e2e-${randomUUID()}`;
  const database = openTestDatabase();
  const version = Date.UTC(2026, 11, 18);

  test.beforeAll(async () => {
    await addPeople(database.db, userId);
    await database.db
      .insert(database.schema.profilePictures)
      .values({ userId, contentType: "image/png", data, updatedAt: new Date(version) });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, userId));
    await database.close();
  });

  test("shows the stored picture in the header and on the profile", async ({ context, page, request }) => {
    const image = `/api/profile-pictures/${userId}?v=${version}`;
    await signInAs(context, { id: userId, name: "Abebe Bikila", image });
    await page.goto("/profile");

    await expect(page.getByRole("button", { name: "Change your picture" })).toBeVisible();
    await expect(page.getByRole("main").locator("img").first()).toHaveJSProperty("complete", true);
    expect(await page.getByRole("main").locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    const response = await request.get(image);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
  });
});
