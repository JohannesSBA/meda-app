import { expect, test } from "@playwright/test";

// The list needs a database, which the e2e run doesn't have yet; the list itself is covered by
// my-events-list.test.tsx against an in-memory Postgres.
test("sends signed-out visitors from your events to sign in", async ({ page }) => {
  await page.goto("/my-events");
  await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
});
