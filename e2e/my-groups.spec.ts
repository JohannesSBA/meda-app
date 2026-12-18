import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { openTestDatabase } from "./database";
import { signInAs } from "./session";

// Signed-out visitors never reach the group pages.
for (const path of ["/my-groups", "/my-groups/00000000-0000-4000-8000-000000000000"]) {
  test(`sends signed-out visitors from ${path} to sign in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/auth\/sign-in(\?|$)/);
  });
}

test.describe("signed-in", () => {
  // A person only this worker uses, so parallel tests sharing the database don't collide.
  const userId = `e2e-${randomUUID()}`;
  const ownerId = `e2e-${randomUUID()}`;
  const database = openTestDatabase();

  test.afterAll(async () => {
    // Memberships go with their groups (on delete cascade).
    const { groups } = database.schema;
    await database.db.delete(groups).where(inArray(groups.createdBy, [userId, ownerId]));
    await database.close();
  });

  test("starts a group, opens it and finds it in the list", async ({ context, page }) => {
    await signInAs(context, { id: userId, name: "Abebe Bikila", email: "abebe@example.com" });
    await page.goto("/my-groups");
    await expect(page.getByRole("heading", { name: "You're not in a group yet" })).toBeVisible();

    await page.getByRole("textbox", { name: "Group name" }).fill("Bole Tuesday futsal");
    await page.getByRole("radio", { name: /Regular game/ }).check();
    await page.getByRole("textbox", { name: /Where do you usually play/ }).fill("Bole");
    await page.getByRole("button", { name: "Start the group" }).click();

    await expect(page).toHaveURL(/\/my-groups\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bole Tuesday futsal");
    await expect(page.getByText("Plays in Bole")).toBeVisible();

    await page.getByRole("link", { name: "All your groups" }).click();
    await expect(page.getByRole("link", { name: /Bole Tuesday futsal/ })).toContainText("Regular game · Bole · 1 member");
  });

  test("hides a group from people outside it", async ({ context, page }) => {
    const { groups, groupMembers } = database.schema;
    const [group] = await database.db
      .insert(groups)
      .values({ name: "Someone else's team", kind: "team", createdBy: ownerId })
      .returning({ id: groups.id });
    await database.db.insert(groupMembers).values({ groupId: group.id, userId: ownerId, role: "organizer" });

    await signInAs(context, { id: userId, name: "Kenenisa Bekele", email: "kenenisa@example.com" });
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await page.goto(`/my-groups/${group.id}`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByText("Someone else's team")).toHaveCount(0);
  });
});
