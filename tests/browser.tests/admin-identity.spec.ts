import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";

test("giving and removing admin rights applies to someone already signed in", async ({ context, page }) => {
  const database = openTestDatabase();
  const { users } = database.schema;
  try {
    const { id } = await signInAs(context, { name: "Role check" });
    const setRole = (role: "user" | "admin") => database.db.update(users).set({ role, twoFactorEnabled: true }).where(eq(users.id, id));
    await page.goto("/admin");
    await expect(page.getByText("This page could not be found.")).toBeVisible();

    await setRole("admin");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Admin", exact: true })).toBeVisible();

    await setRole("user");
    await page.reload();
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  } finally {
    await database.close();
  }
});
