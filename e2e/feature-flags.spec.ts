import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { eq, sql } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "./database";
import { withFlagToItself } from "./feature-flags";
import { signInAs } from "./session";

const KEY = "feature_flags_demo";
const NAME = "Feature flag preview";

/** The admin Feature Flags screen (MED-12): real saves, conflicts and who may see it. */
test.describe("feature flags console", () => {
  const database = openTestDatabase();
  test.afterAll(() => database.close());

  const flagRow = (page: Page) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: NAME }) });
  async function savedFlag() {
    const { featureFlags } = database.schema;
    const [flag] = await database.db.select().from(featureFlags).where(eq(featureFlags.key, KEY));
    return flag;
  }

  test("an admin turns a feature on and off, and the state and history persist", async ({ context, page }) => {
    await withFlagToItself(database, KEY, async () => {
      await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner", email: "owner@example.com" });
      await page.goto("/admin");
      await page.getByRole("link", { name: "Feature Flags" }).click();
      const row = flagRow(page);
      await expect(row.getByText("Off", { exact: true })).toBeVisible();

      await row.getByRole("button", { name: `Turn on: ${NAME}` }).click();
      await expect(row.getByText("Feature flag saved.")).toBeVisible();
      await expect(row.getByText("On", { exact: true })).toBeVisible();
      await expect(page.getByText(`${NAME}: Off → On`)).toBeVisible();
      expect(await savedFlag()).toMatchObject({ enabled: true, version: 1 });

      await page.reload();
      await expect(row.getByText("On", { exact: true })).toBeVisible();
      await row.getByRole("button", { name: `Turn off: ${NAME}` }).click();
      await expect(page.getByText(`${NAME}: On → Off`)).toBeVisible();
      await expect(row.getByText("Off", { exact: true })).toBeVisible();
      expect(await savedFlag()).toMatchObject({ enabled: false, version: 2 });
    });
  });

  test("a change made from an outdated screen is refused, then works from the current state", async ({ context, page }) => {
    await withFlagToItself(database, KEY, async () => {
      await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner", email: "owner@example.com" });
      await page.goto("/admin/feature-flags");
      const row = flagRow(page);
      await expect(row.getByRole("button", { name: `Turn on: ${NAME}` })).toBeEnabled();

      const { featureFlags } = database.schema;
      await database.db.update(featureFlags).set({ enabled: true, version: sql`${featureFlags.version} + 1` }).where(eq(featureFlags.key, KEY));
      await row.getByRole("button", { name: `Turn on: ${NAME}` }).click();
      await expect(row.getByRole("alert")).toHaveText("Someone changed this feature. Review the current state and try again.");
      expect(await savedFlag()).toMatchObject({ enabled: true, version: 1 });

      await row.getByRole("button", { name: `Turn off: ${NAME}` }).click();
      await expect(row.getByText("Feature flag saved.")).toBeVisible();
      await expect(row.getByRole("alert")).toHaveCount(0);
      expect(await savedFlag()).toMatchObject({ enabled: false, version: 2 });
    });
  });

  test("is a 404 for everyone who isn't an admin, on the screen and the API", async ({ context, page }) => {
    await page.goto("/admin/feature-flags");
    await expect(page.getByText("This page could not be found.")).toBeVisible();

    await signInAs(context, { id: `flag-guest-${randomUUID()}`, name: "Guest", email: "guest@example.com" });
    await page.goto("/admin/feature-flags");
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByRole("heading", { name: NAME })).toHaveCount(0);
    expect((await page.request.get("/api/admin/feature-flags")).status()).toBe(404);
    const change = await page.request.patch("/api/admin/feature-flags", { data: { key: KEY, enabled: true, version: 0 } });
    expect(change.status()).toBe(404);
  });
});
