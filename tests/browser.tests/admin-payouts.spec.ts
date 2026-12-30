import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { addPeople } from "@/tests/support/test-people";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

/** Payouts held for an admin's look (issue #82): released or stopped at /admin/payouts. */
test.describe("admin payouts", () => {
  const database = openTestDatabase();
  const tag = randomUUID().slice(0, 8);
  const host = `payout-host-${tag}`;
  const eventIds: string[] = [];

  async function heldPayout(title: string): Promise<string> {
    const { events, hostPayouts } = database.schema;
    await addPeople(database.db, host);
    const [event] = await database.db
      .insert(events)
      .values({ title, kind: "running", venue: "Meskel Square", area: "Kirkos", latitude: 9.01, longitude: 38.76, startsAt: new Date(Date.UTC(2026, 0, 4, 4)), durationMinutes: 90, priceSantim: 10000, capacity: 20, organizerId: host })
      .returning({ id: events.id });
    eventIds.push(event.id);
    await database.db.insert(hostPayouts).values({ eventId: event.id, hostId: host, amountSantim: 38000, feeSantim: 2000, status: "review", reviewReason: "few-check-ins", dueAt: new Date(Date.UTC(2026, 0, 7, 5, 30)) });
    return event.id;
  }

  test.afterAll(async () => {
    const { adminActions, events, hostPayouts, users } = database.schema;
    if (eventIds.length) {
      await database.db.delete(adminActions).where(inArray(adminActions.targetId, eventIds));
      await database.db.delete(hostPayouts).where(inArray(hostPayouts.eventId, eventIds));
      await database.db.delete(events).where(inArray(events.id, eventIds));
    }
    await database.db.delete(users).where(eq(users.id, host));
    await database.close();
  });

  test("an admin releases a payout under review, and it leaves the list", async ({ context, page }, testInfo) => {
    const title = `Quiet run ${tag} ${testInfo.project.name}`;
    const eventId = await heldPayout(title);
    await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner", password: "admin-password", hoursAgo: 1 });
    await page.goto("/admin");
    await page.getByRole("link", { name: "Payouts to check" }).click();

    const row = page.getByRole("listitem", { name: title });
    await expect(row).toContainText("Few tickets scanned at the door (0 / 0)");
    await expect(row).toContainText("380 ETB to the host (Meda's fee 20 ETB)");
    // They signed in an hour ago, so nothing moves until they type their password again (MED-45).
    await row.getByRole("button", { name: `Release the payout for ${title}` }).click();
    await expect(page.getByText(/^Nothing was done yet\./)).toBeVisible();
    await page.getByLabel("Your password", { exact: true }).fill("admin-password");
    await page.getByRole("button", { name: "Confirm password" }).click();
    await expect(toast(page, "Password confirmed. You can go ahead.")).toBeVisible();
    await row.getByRole("button", { name: `Release the payout for ${title}` }).click();
    await expect(toast(page, "Payout released. It goes out with the next payout run.")).toBeVisible();
    await expect(page.getByRole("listitem", { name: title })).toHaveCount(0);

    const [payout] = await database.db.select().from(database.schema.hostPayouts).where(eq(database.schema.hostPayouts.eventId, eventId));
    expect(payout).toMatchObject({ status: "due", reviewedBy: E2E_ADMIN_ID });
  });

  test("is a 404 for anyone who isn't an admin", async ({ context, page }) => {
    await signInAs(context, { id: host, name: "Host" });
    await page.goto("/admin/payouts");
    await expect(page.getByText("This page could not be found.")).toBeVisible();
  });
});
