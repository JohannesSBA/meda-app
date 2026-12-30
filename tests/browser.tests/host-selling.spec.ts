import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { person } from "@/tests/support/test-people";
import { openRow, openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/** Admins change how a host sells (issue #83): pay at checkout, and the new-host limit. */
test.describe("host selling on the admin page", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const hostId = `seller-${tag}`;
  const hostName = `Kenenisa ${tag}`;

  test.beforeAll(async () => {
    const { hostPayoutAccounts, users } = database.schema;
    await database.db.insert(users).values(person(hostId, hostName));
    await database.db.insert(hostPayoutAccounts).values({
      userId: hostId,
      chapaSubaccountId: `sub-${tag}`,
      bankCode: "946",
      bankName: "Commercial Bank of Ethiopia",
      accountName: `KENENISA ${tag} BEKELE`.toUpperCase(),
      accountLast4: "4321",
    });
  });

  test.afterAll(async () => {
    const { adminActions, hostLimits, hostPayoutAccounts, users } = database.schema;
    await database.db.delete(adminActions).where(eq(adminActions.targetId, hostId));
    await database.db.delete(hostLimits).where(eq(hostLimits.userId, hostId));
    await database.db.delete(hostPayoutAccounts).where(eq(hostPayoutAccounts.userId, hostId));
    await database.db.delete(users).where(eq(users.id, hostId));
    await database.close();
  });

  test("an admin approves paying a host at checkout and lifts their limit, and both are logged", async ({ context, page }) => {
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
    await page.goto(`/admin?q=${encodeURIComponent(tag)}`);
    const row = () => page.getByRole("listitem", { name: hostName });
    await openRow(row());
    await expect(row()).toContainText("Paid after each event");
    await expect(row()).toContainText("New-host limit on");

    await row().getByRole("button", { name: `Pay ${hostName} at checkout instead of after each event` }).click();
    await expect(toast(page, "Their ticket money now goes to their bank account at checkout.")).toBeVisible();
    await expect(row()).toContainText("Paid at checkout");
    // Paid at checkout means no limit; the button to lift it stays for when that's revoked.
    await expect(row()).toContainText("New-host limit lifted");

    await row().getByRole("button", { name: `Hold ${hostName}'s ticket money until after each event` }).click();
    await expect(row()).toContainText("Paid after each event");
    await row().getByRole("button", { name: `Lift the new-host limit for ${hostName}` }).click();
    await expect(toast(page, "New-host limit lifted.")).toBeVisible();
    await expect(row().getByRole("button", { name: `Put the new-host limit back for ${hostName}` })).toBeVisible();

    await openSection(page, "Recent admin actions");
    await expect(page.getByText(`Approved paying at checkout for ${hostName}`).first()).toBeVisible();
    await expect(page.getByText(`Lifted the new-host limit for ${hostName}`).first()).toBeVisible();
  });
});
