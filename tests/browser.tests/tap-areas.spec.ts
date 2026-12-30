import { expect, test, type Locator } from "@playwright/test";
import { signInAs } from "@/tests/support/browser/session";

/** A fingertip needs 44px (WCAG 2.5.5), so a press 20px above or below the middle must still count. */
async function reachesAFingertip(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  return target.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const middle = box.top + box.height / 2;
    return [middle - 20, middle + 20].every((y) => element.contains(document.elementFromPoint(x, y)));
  });
}

test.describe("links that stand alone", () => {
  test("are as tall as a fingertip before signing in", async ({ page }) => {
    await page.goto("/auth/sign-in");
    expect(await reachesAFingertip(page.getByRole("link", { name: "Meda", exact: true }))).toBe(true);

    await page.goto("/events");
    expect(await reachesAFingertip(page.getByRole("link", { name: "Meda", exact: true }))).toBe(true);
    expect(await reachesAFingertip(page.getByRole("link", { name: "Map", exact: true }))).toBe(true);
    expect(await reachesAFingertip(page.getByRole("button", { name: "Filter events" }))).toBe(true);
    expect(await reachesAFingertip(page.getByRole("button", { name: /All of Ethiopia/ }))).toBe(true);
  });

  test("are as tall as a fingertip on the profile", async ({ page }) => {
    await signInAs(page.context(), { name: "Abebe Bikila" });
    await page.goto("/profile");
    expect(await reachesAFingertip(page.getByRole("main").getByRole("link", { name: "Settings" }))).toBe(true);
  });
});
