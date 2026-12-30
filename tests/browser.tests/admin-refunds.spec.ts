import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

test.describe("admin refunds", () => {
  const database = openTestDatabase();
  const paymentIds: string[] = [];

  async function addOwedPayment(amountSantim: number): Promise<{ id: string; txRef: string }> {
    const txRef = `meda-${randomUUID().replaceAll("-", "")}`;
    const [row] = await database.db
      .insert(database.schema.payments)
      .values({ txRef, chapaReference: `AP${txRef.slice(-8)}`, amountSantim, spots: 1, status: "refund_due", payerEmail: "refund-guest@example.com", createdAt: new Date(Date.UTC(2020, 0, 1)) })
      .returning({ id: database.schema.payments.id });
    paymentIds.push(row.id);
    return { id: row.id, txRef };
  }

  test.afterAll(async () => {
    if (paymentIds.length) await database.db.delete(database.schema.payments).where(inArray(database.schema.payments.id, paymentIds));
    await database.close();
  });

  test("refunds an owed payment through Chapa, then confirms it's done", async ({ context, page }) => {
    const owed = await addOwedPayment(12345);
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });

    await page.goto("/admin/refunds");
    const row = page.getByRole("listitem").filter({ hasText: owed.txRef });
    await expect(row).toContainText("refund-guest@example.com");
    await row.getByRole("button", { name: "Refund with Chapa" }).click();

    await expect(toast(page, "Chapa is refunding it. Check back later to confirm it's done.")).toBeVisible();
    await page.getByRole("listitem").filter({ hasText: owed.txRef }).getByRole("button", { name: "Check with Chapa" }).click();
    await expect(toast(page, "Marked refunded.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: owed.txRef })).toHaveCount(0);

    const [saved] = await database.db.select().from(database.schema.payments).where(eq(database.schema.payments.id, owed.id));
    expect(saved).toMatchObject({ status: "refunded", refundMethod: "chapa", refundedBy: E2E_ADMIN_ID });
  });

  test("is a 404 for anyone who isn't an admin", async ({ context, page }) => {
    await signInAs(context, { id: `guest-${randomUUID()}`, name: "Not Admin" });
    await page.goto("/admin/refunds");
    // The page streams, so the 404 shows as Next's not-found page rather than the HTTP status.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Refund with Chapa" })).toHaveCount(0);
  });

  test("is a 404 for a signed-out visitor too, not a sign-in page", async ({ page }) => {
    await page.goto("/admin/refunds");
    await expect(page).toHaveURL(/\/admin\/refunds$/);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });
});
