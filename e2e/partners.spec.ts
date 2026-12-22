import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import { E2E_ADMIN_ID, openTestDatabase } from "./database";
import { withFlagToItself } from "./feature-flags";
import { signInAs } from "./session";

/** An admin sets up a partner, its owner accepts the invite, and the deal shows on the admin page (MED-17). */
test.describe("partners", () => {
  const database = openTestDatabase();
  test.afterAll(() => database.close());

  test("from a new deal to an owner who accepted", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const name = `Pitch ${tag}`;
    const email = `owner-${tag}@example.com`;
    const adminContext = await browser.newContext();
    await signInAs(adminContext, { id: E2E_ADMIN_ID, name: "Admin", email: "admin@example.com" });
    const admin = await adminContext.newPage();

    await withFlagToItself(database, "partner_workspace", async () => {
      await admin.goto("/admin/partners");
      await expect(admin.getByText(/Partner accounts are turned off/)).toBeVisible();
      await expect(admin.getByRole("link", { name: "Add a partner" })).toHaveCount(0);

      await db.update(schema.featureFlags).set({ enabled: true }).where(eq(schema.featureFlags.key, "partner_workspace"));
      await admin.reload();
      await admin.getByRole("link", { name: "Add a partner" }).click();
      await admin.getByLabel("Pitch or organization").fill(name);
      await admin.getByLabel("Owner's email").fill(email);
      await admin.getByLabel("Fee in ETB").fill("lots");
      await admin.getByRole("button", { name: "Add and send invite" }).click();
      await expect(admin.getByText(/Enter an amount from/)).toBeVisible();
      await admin.getByLabel("Fee in ETB").fill("5000");
      await admin.getByRole("button", { name: "Add and send invite" }).click();
      // Email is off in e2e, so the page says to send it again.
      await expect(admin.getByRole("status")).toHaveText(/the invite email didn't go out/);
      await expect(admin.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(admin.getByText("Not paid yet")).toBeVisible();

      // The code is only ever in the email, so give the invite one this test knows.
      const code = `e2e-${randomUUID()}`;
      await db.update(schema.organizationInvites).set({ codeHash: hashInviteCode(code) }).where(eq(schema.organizationInvites.email, email));
      const ownerContext = await browser.newContext();
      const owner = await ownerContext.newPage();
      await owner.goto(`/partner-invite/${code}`);
      await expect(owner.getByRole("heading", { name: `Run ${name} on Meda` })).toBeVisible();
      await owner.getByRole("link", { name: "Create account" }).click();
      await expect(owner).toHaveURL(/\/auth\/sign-up/);
      await signInAs(ownerContext, { id: `owner-${tag}`, name: "Sara Owner", email });
      await owner.goto(`/partner-invite/${code}`);
      await owner.getByRole("button", { name: "Accept invite" }).click();
      await expect(owner.getByRole("heading", { name: `You run ${name}` })).toBeVisible();
      await owner.goto("/admin/partners");
      await expect(owner.getByText("This page could not be found.")).toBeVisible();
      await ownerContext.close();

      await admin.reload();
      await expect(admin.getByText("Sara Owner")).toBeVisible();
      await admin.getByRole("button", { name: /^Mark paid until/ }).click();
      await expect(admin.getByRole("status")).toHaveText("Payment recorded.");
      await admin.getByRole("button", { name: "Pause partner" }).click();
      await expect(admin.getByRole("status")).toHaveText("Partner paused.");
      await expect(admin.getByRole("button", { name: "Resume partner" })).toBeVisible();
      await expect(admin.getByText(/^Paid until/).first()).toBeVisible();
    });
    await db.delete(schema.organizations).where(eq(schema.organizations.name, name));
    await adminContext.close();
  });
});
