import { expect, test } from "@playwright/test";

test.describe("landing page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("shows the offer and the next step first", async ({ page }) => {
    await expect(page).toHaveTitle(/Meda/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "Find a group run, a yoga class, a game or a workshop. Book your spot.",
    );
    const seeWhatsOn = page.getByRole("link", { name: "See what's on" });
    await expect(seeWhatsOn).toBeInViewport();
  });

  test("'See what's on' opens the event list", async ({ page }) => {
    await page.getByRole("link", { name: "See what's on" }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.getByRole("heading", { level: 1, name: "What's on" })).toBeVisible();
  });

  test("shows a week of examples right under the opening", async ({ page }) => {
    const week = page.getByRole("region", { name: "A week on Meda" });
    await expect(week.getByRole("heading", { level: 2 })).toBeInViewport();
    await expect(week.getByText(/These are examples/)).toBeVisible();
    await expect(week.getByRole("article")).toHaveCount(6);
  });

  test("the heading's board flips through kinds of event, and holds still for reduced motion", async ({ page }) => {
    const board = page.locator("h1 .split-flap-text");
    await expect(board).toHaveText(/GROUP RUN/);
    await expect(board).toHaveText(/YOGA CLASS/, { timeout: 8000 });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(board).toHaveText(/GROUP RUN/);
    await page.waitForTimeout(3500);
    await expect(board).toHaveText(/GROUP RUN/);
  });

  test("each kind of event opens the event list filtered to it", async ({ page }) => {
    await page.locator("#kinds").getByRole("link", { name: "Running events" }).click();
    await expect(page).toHaveURL(/\/events\?kind=running$/);
  });

  test("keeps the top bar slim and reaches every section from it", async ({ page }) => {
    const nav = page.getByRole("navigation", { name: "Main" });
    expect((await nav.boundingBox())!.height).toBeLessThan(80);
    const kinds = nav.getByRole("link", { name: "Kinds of event" });
    if (!(await kinds.first().isVisible())) {
      // Small screens fold the section links behind "Menu".
      await nav.getByText("Menu", { exact: true }).click();
    }
    await nav.getByRole("link", { name: "Kinds of event" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/#kinds$/);
    await expect(nav.getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("keeps the open menu inside the screen on the narrowest phones", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByText("Menu", { exact: true }).click();
    for (const link of await nav.getByRole("link").filter({ visible: true }).all()) {
      const box = (await link.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
  });

  test("never scrolls sideways", async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("shows a visible focus ring on keyboard focus", async ({ page }) => {
    const findMatch = page.getByRole("link", { name: "See what's on" });
    await findMatch.focus();
    // Focus from script doesn't count as keyboard focus, so tab in from the element before.
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(findMatch).toBeFocused();
    const outline = await findMatch.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
  });
});
