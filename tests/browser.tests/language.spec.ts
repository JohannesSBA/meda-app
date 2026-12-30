import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";

test("switches the app to Amharic from the header and remembers it", async ({ page }) => {
  await page.goto("/events");
  await page.getByRole("button", { name: "Switch language to አማርኛ" }).click();

  // The page re-renders in place: the header now speaks Amharic and offers English back.
  await expect(page.getByRole("searchbox", { name: "ዝግጅቶችን ይፈልጉ" })).toBeVisible();
  await expect(page.getByRole("button", { name: "ቋንቋውን ወደ English ቀይር" })).toBeVisible();
  await expect(page.locator('[lang="am-ET"]').first()).toBeAttached();

  // The choice is a cookie, so it holds on the next visit.
  await page.goto("/events");
  await expect(page.getByRole("searchbox", { name: "ዝግጅቶችን ይፈልጉ" })).toBeVisible();

  await page.getByRole("button", { name: "ቋንቋውን ወደ English ቀይር" }).click();
  await expect(page.getByRole("searchbox", { name: "Search events" })).toBeVisible();
});

test("starts in Amharic for a browser set to it", async ({ browser }) => {
  const context = await browser.newContext({ locale: "am-ET" });
  const page = await context.newPage();
  await page.goto("/events");
  await expect(page.getByRole("searchbox", { name: "ዝግጅቶችን ይፈልጉ" })).toBeVisible();
  await context.close();
});

test("picks the language in settings", async ({ context, page }) => {
  await signInAs(context, { id: `e2e-${randomUUID()}`, name: "Abebe Bikila" });
  await page.goto("/settings");

  await openSection(page, "Language");
  await page.getByRole("button", { name: "አማርኛ", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ቅንብሮች");
  await expect(page.getByRole("button", { name: "አማርኛ", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveTitle("ቅንብሮች · Meda");

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("እንኳን ደህና መጡ፣ Abebe");
});

test("signs in in Amharic, with mistakes explained in Amharic", async ({ page }) => {
  await page.goto("/auth/sign-in");
  await page.getByRole("button", { name: "Switch language to አማርኛ" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ይግቡ");
  await expect(page).toHaveTitle("ይግቡ · Meda");
  await page.getByLabel("ኢሜይል").fill("abebe");
  await page.getByLabel("የይለፍ ቃል").fill("secret-password");
  await page.getByRole("button", { name: "ይግቡ", exact: true }).click();
  await expect(page.getByLabel("ኢሜይል")).toHaveAccessibleDescription("ትክክለኛ የኢሜይል አድራሻ ያስገቡ።");
});
