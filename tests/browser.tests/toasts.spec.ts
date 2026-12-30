import { expect, test } from "@playwright/test";
import { openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { latestToast, toast, toasts } from "@/tests/support/browser/toasts";

// Issue #102: every action's result is a toast, the same on every screen.
test.describe("toasts", () => {
  test("a wrong password is an error toast that leaves focus alone and closes", async ({ page }) => {
    await page.goto("/auth/sign-in");
    await page.getByLabel("Email").fill(`nobody-${Date.now()}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    const message = toast(page, "That email and password don't match. Try again.");
    await expect(message).toBeVisible();
    // Screen readers hear it from the hidden alert region; focus stays where the person was.
    await expect(page.getByRole("alert").filter({ hasText: "That email and password don't match. Try again." })).toHaveCount(1);
    expect(await page.evaluate(() => document.activeElement?.closest("li") ?? null)).toBeNull();

    await message.getByRole("button", { name: "Close message" }).click();
    await expect(toasts(page)).toHaveCount(0);
  });

  test("saving settings says so, then goes away on its own", async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila" });
    await page.goto("/settings");
    await openSection(page, "Name");
    await page.getByRole("textbox", { name: "Your name" }).fill("Abebe B.");
    await page.getByRole("button", { name: "Save name" }).click();

    await expect(latestToast(page)).toHaveText("Name saved.");
    await expect(page.getByRole("status").filter({ hasText: "Name saved." })).toHaveCount(1);
    await expect(toasts(page)).toHaveCount(0, { timeout: 8_000 });
  });

  test("sits inside a phone screen", async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(context, { name: "Abebe Bikila" });
    await page.goto("/settings");
    await openSection(page, "Name");
    await page.getByRole("textbox", { name: "Your name" }).fill("Abebe B.");
    await page.getByRole("button", { name: "Save name" }).click();

    const box = await latestToast(page).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  });

  test("shows over an open sheet", async ({ context, page }) => {
    await signInAs(context, { name: "Abebe Bikila" });
    await page.goto("/profile");
    await page.getByRole("button", { name: "Change your picture" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });

    await expect(latestToast(page)).toBeVisible();
    await expect(sheet).toBeVisible();
    const isOnTop = await latestToast(page).evaluate((item) => {
      const box = item.getBoundingClientRect();
      return item.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    });
    expect(isOnTop).toBe(true);
  });

  test("doesn't slide in for people who ask for less motion", async ({ context, page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signInAs(context, { name: "Abebe Bikila" });
    await page.goto("/settings");
    await openSection(page, "Name");
    await page.getByRole("textbox", { name: "Your name" }).fill("Abebe B.");
    await page.getByRole("button", { name: "Save name" }).click();

    await expect(latestToast(page)).toBeVisible();
    expect(await latestToast(page).evaluate((item) => getComputedStyle(item).animationName)).toBe("none");
  });
});
