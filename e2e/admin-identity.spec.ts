import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

test("database admin access changes apply to the same signed-in session", async ({ context, page }) => {
  const database = openTestDatabase();
  const id = `role-check-${randomUUID()}`;
  const { userProfiles } = database.schema;
  try {
    await signInAs(context, { id, name: "Role check", email: "role-check@example.com" });
    await page.goto("/admin");
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    const [profile] = await database.db.select().from(userProfiles).where(eq(userProfiles.userId, id));
    expect(profile.isAdmin).toBe(false);

    await database.db.update(userProfiles).set({ isAdmin: true }).where(eq(userProfiles.userId, id));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Admin", exact: true })).toBeVisible();

    await database.db.update(userProfiles).set({ isAdmin: false }).where(eq(userProfiles.userId, id));
    await page.reload();
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    expect((await database.db.select().from(userProfiles).where(eq(userProfiles.userId, id)))[0].isAdmin).toBe(false);
  } finally {
    await database.db.delete(userProfiles).where(eq(userProfiles.userId, id));
    await database.close();
  }
});
