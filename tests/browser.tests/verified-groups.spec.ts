import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";
import { openSection } from "@/tests/support/browser/menu-sections";
import { toast } from "@/tests/support/browser/toasts";

/** Meda admins verify groups; the badge shows next to the group's name (issue #79). */
test.describe("verified groups", () => {
  const database = openTestDatabase();
  const organizer = `organizer-${randomUUID()}`;
  const name = `Verified ${randomUUID().slice(0, 8)} club`;
  let groupId = "";

  test.beforeAll(async () => {
    const [group] = await database.db
      .insert(database.schema.groups)
      .values({ name, kind: "club", area: "Kirkos", createdBy: organizer })
      .returning({ id: database.schema.groups.id });
    groupId = group.id;
    await addPeople(database.db, organizer);
    await database.db.insert(database.schema.groupMembers).values({ groupId, userId: organizer, role: "organizer" });
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.groups).where(eq(database.schema.groups.id, groupId));
    await database.db.delete(database.schema.users).where(eq(database.schema.users.id, organizer));
    await database.close();
  });

  test("an admin verifies a group, its organizer sees the badge, and a rename removes it", async ({ browser }) => {
    const adminContext = await browser.newContext();
    await signInAs(adminContext, { id: E2E_ADMIN_ID, name: "Admin" });
    const admin = await adminContext.newPage();
    await admin.goto(`/admin/groups?q=${encodeURIComponent(name)}`);
    await admin.getByRole("button", { name: `Verify ${name}` }).click();
    await expect(toast(admin, "Group verified.")).toBeVisible();
    await expect(admin.getByRole("button", { name: `Remove the verified badge from ${name}` })).toBeVisible();
    await adminContext.close();

    const context = await browser.newContext();
    await signInAs(context, { id: organizer, name: "Organizer" });
    const page = await context.newPage();
    await page.goto(`/my-groups/${groupId}`);
    const badge = page.getByRole("heading", { level: 1 }).getByRole("button", { name: /^Verified/ });
    await badge.click();
    await expect(page.getByText(/a Meda admin checked this group/)).toBeVisible();
    await page.keyboard.press("Escape");

    await openSection(page, "Edit the group");
    await page.getByLabel("Group name").fill(`${name} renamed`);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${name} renamed`);
    await expect(page.getByRole("heading", { level: 1 }).getByRole("button")).toHaveCount(0);
    await context.close();
  });

  test("organizers can't reach the admin page", async ({ context, page }) => {
    await signInAs(context, { id: organizer, name: "Organizer" });
    await page.goto("/admin/groups");
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Verify / })).toHaveCount(0);
  });
});
