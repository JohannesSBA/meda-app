import { expect, test } from "@playwright/test";

// Group pages need a database, which the e2e run doesn't have yet; they're covered by the
// integration tests next to them, against an in-memory Postgres.
for (const path of ["/my-groups", "/my-groups/00000000-0000-4000-8000-000000000000"]) {
  test(`sends signed-out visitors from ${path} to sign in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
  });
}
