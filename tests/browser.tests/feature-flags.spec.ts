import { randomUUID } from "node:crypto";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { eq, sql } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { openRow } from "@/tests/support/browser/menu-sections";
import { withFlagToItself } from "@/tests/support/browser/feature-flags";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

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
      await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
      await page.goto("/admin");
      await page.getByRole("link", { name: "Feature Flags" }).click();
      const row = flagRow(page);
      await expect(row.getByText("Off", { exact: true })).toBeVisible();
      await openRow(row);

      await row.getByRole("button", { name: `Turn on: ${NAME}` }).click();
      await expect(toast(page, "Feature flag saved.").first()).toBeVisible();
      await expect(row.getByText("On", { exact: true })).toBeVisible();
      await expect(page.getByText(`${NAME}: Off → On`)).toBeVisible();
      expect(await savedFlag()).toMatchObject({ enabled: true, version: 1 });

      await page.reload();
      await expect(row.getByText("On", { exact: true })).toBeVisible();
      await openRow(row);
      await row.getByRole("button", { name: `Turn off: ${NAME}` }).click();
      await expect(page.getByText(`${NAME}: On → Off`)).toBeVisible();
      await expect(row.getByText("Off", { exact: true })).toBeVisible();
      expect(await savedFlag()).toMatchObject({ enabled: false, version: 2 });
    });
  });

  test("a change made from an outdated screen is refused, then works from the current state", async ({ context, page }) => {
    await withFlagToItself(database, KEY, async () => {
      await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
      await page.goto("/admin/feature-flags");
      const row = flagRow(page);
      await openRow(row);
      await expect(row.getByRole("button", { name: `Turn on: ${NAME}` })).toBeEnabled();

      const { featureFlags } = database.schema;
      await database.db.update(featureFlags).set({ enabled: true, version: sql`${featureFlags.version} + 1` }).where(eq(featureFlags.key, KEY));
      await row.getByRole("button", { name: `Turn on: ${NAME}` }).click();
      await expect(toast(page, "Someone changed this feature. Review the current state and try again.")).toBeVisible();
      expect(await savedFlag()).toMatchObject({ enabled: true, version: 1 });

      await row.getByRole("button", { name: `Turn off: ${NAME}` }).click();
      await expect(toast(page, "Feature flag saved.").first()).toBeVisible();
      expect(await savedFlag()).toMatchObject({ enabled: false, version: 2 });
    });
  });

  test("is a 404 for everyone who isn't an admin, on the screen and the API", async ({ context, page }) => {
    await page.goto("/admin/feature-flags");
    await expect(page.getByText("This page could not be found.")).toBeVisible();

    await signInAs(context, { id: `flag-guest-${randomUUID()}`, name: "Guest" });
    await page.goto("/admin/feature-flags");
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByRole("heading", { name: NAME })).toHaveCount(0);
    expect(await callApi(page, "/api/admin/feature-flags")).toMatchObject({ status: 404 });
    expect(await callApi(page, "/api/admin/feature-flags", { key: KEY, enabled: true, version: 0 })).toMatchObject({ status: 404 });
  });

  test("an admin viewing Meda as someone can't see or change flags", async ({ context, page }) => {
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner", impersonatedBy: "another-admin" });
    await page.goto("/admin/feature-flags");
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    expect(await callApi(page, "/api/admin/feature-flags")).toMatchObject({ status: 404 });
    expect(await callApi(page, "/api/admin/feature-flags", { key: KEY, enabled: true, version: 0 })).toMatchObject({ status: 404 });
  });

  test("two admins changing a flag at once: one wins, one is told, and history has one entry", async ({ context, page }) => {
    await withFlagToItself(database, KEY, async () => {
      await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
      await page.goto("/admin/feature-flags");
      const change = { key: KEY, enabled: true, version: 0 };
      const answers = await Promise.all([1, 2, 3, 4].map(() => callApi(page, "/api/admin/feature-flags", change)));
      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409, 409, 409]);
      expect(await savedFlag()).toMatchObject({ enabled: true, version: 1 });
      const { featureFlagChanges } = database.schema;
      const history = await database.db.select().from(featureFlagChanges).where(eq(featureFlagChanges.key, KEY));
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({ actorId: E2E_ADMIN_ID, oldEnabled: false, newEnabled: true, version: 1 });
    });
  });

  /** The pilot (MED-13) from switch to screen to server: on, used, off, refused, on again. */
  test("the pilot feature follows its flag for the screen and for direct calls", async ({ browser, context, page }) => {
    await withFlagToItself(database, KEY, async () => {
      const guest = await openAsGuest(browser);
      try {
        await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
        await page.goto("/admin/feature-flags");
        const row = flagRow(page);
        const preview = page.getByRole("button", { name: "Check preview backend" });
        await expect(row.getByText("Off", { exact: true })).toBeVisible();
        await expect(preview).toHaveCount(0);
        expect(await callApi(guest, PREVIEW)).toEqual({ status: 503, body: { error: "feature_disabled" } });

        await openRow(row);
        await row.getByRole("button", { name: `Turn on: ${NAME}` }).click();
        await preview.click();
        await expect(page.getByText("The protected backend operation ran.")).toBeVisible();
        expect(await callApi(guest, PREVIEW)).toEqual({ status: 200, body: { available: true } });
        expect(await callApi(guest, "/api/feature-flags")).toMatchObject({ status: 200, body: { [KEY]: true } });

        // Turned off elsewhere: this screen is out of date, and the server still refuses.
        const { featureFlags } = database.schema;
        await database.db.update(featureFlags).set({ enabled: false, version: 2 }).where(eq(featureFlags.key, KEY));
        await preview.click();
        await expect(page.getByText("This feature is currently unavailable.")).toBeVisible();
        expect(await callApi(guest, PREVIEW)).toMatchObject({ status: 503 });
        await page.reload();
        await expect(row.getByText("Off", { exact: true })).toBeVisible();
        await expect(preview).toHaveCount(0);

        await openRow(row);
        await row.getByRole("button", { name: `Turn on: ${NAME}` }).click();
        await expect(preview).toBeVisible();
        expect(await callApi(guest, PREVIEW)).toMatchObject({ status: 200 });
      } finally {
        await guest.context().close();
      }
    });
  });
});

const PREVIEW = "/api/feature-flags/preview";

async function openAsGuest(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await signInAs(context, { id: `flag-guest-${randomUUID()}`, name: "Guest" });
  const page = await context.newPage();
  await page.goto("/dashboard");
  return page;
}

/** Calls the API from the signed-in browser, with its cookies and origin. A `change` is sent as PATCH. */
function callApi(page: Page, path: string, change?: object): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ([url, body]) => {
      const response = await fetch(url, body ? { method: "PATCH", body } : undefined);
      return { status: response.status, body: await response.json() };
    },
    [path, change ? JSON.stringify(change) : null] as const,
  );
}
