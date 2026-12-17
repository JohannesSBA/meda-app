import { expect, test } from "@playwright/test";

test.describe("landing page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("shows the offer and the next step first", async ({ page }) => {
    await expect(page).toHaveTitle(/Meda/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find a match. Book your spot.");
    const findMatch = page.getByRole("link", { name: "Find a match" });
    await expect(findMatch).toBeInViewport();
  });

  test("'Find a match' takes you to this week's schedule", async ({ page }) => {
    await page.getByRole("link", { name: "Find a match" }).click();
    await expect(page).toHaveURL(/#schedule$/);
    await expect(page.getByRole("heading", { level: 2, name: "This week" })).toBeInViewport();
  });

  test("filters the schedule by day", async ({ page }) => {
    const schedule = page.locator("#schedule");
    await schedule.getByRole("button", { name: "Sunday" }).click();
    await expect(schedule.getByRole("heading", { level: 3 })).toHaveText(["Sunday"]);
    await schedule.getByRole("button", { name: "All days" }).click();
    await expect(schedule.getByRole("heading", { level: 3 })).toHaveText(["Saturday", "Sunday", "Monday"]);
  });

  test("works the booking preview with the keyboard", async ({ page }) => {
    const reserve = page.locator("#reserve");
    const more = reserve.getByRole("button", { name: "One spot more" });
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(reserve.getByTestId("booking-total")).toHaveText("300 ETB");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    // The featured sample event has 4 spots left.
    await expect(reserve.getByRole("status")).toHaveText("4");
    await expect(more).toBeDisabled();
    await expect(reserve.getByRole("button", { name: "Booking opens soon" })).toBeDisabled();
  });

  test("never scrolls sideways", async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("shows a visible focus ring on keyboard focus", async ({ page }) => {
    const findMatch = page.getByRole("link", { name: "Find a match" });
    await findMatch.focus();
    // Focus from script doesn't count as keyboard focus, so tab in from the element before.
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(findMatch).toBeFocused();
    const outline = await findMatch.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
  });
});
