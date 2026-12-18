import { expect, test } from "@playwright/test";

// Results need a database, which the e2e run doesn't have yet; the results page itself is
// covered by event-search-results.test.tsx against an in-memory Postgres.
test("sends signed-out visitors from event search to sign in", async ({ page }) => {
  await page.goto("/events?q=bole");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});
