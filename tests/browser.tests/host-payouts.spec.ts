import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "@/tests/support/browser/database";
import { openSection } from "@/tests/support/browser/menu-sections";
import { signInAs } from "@/tests/support/browser/session";
import { toast } from "@/tests/support/browser/toasts";

test.describe("host payouts", () => {
  const database = openTestDatabase();
  const host = `host-${randomUUID()}`;
  let eventId = "";

  test.beforeAll(async () => {
    const [row] = await database.db
      .insert(database.schema.events)
      .values({
        title: `Paid ${randomUUID().slice(0, 8)} run`,
        kind: "Run club",
        venue: "Meskel Square",
        area: "Kirkos",
        latitude: 9.0107,
        longitude: 38.7613,
        startsAt: new Date(Date.UTC(2099, 0, 9, 4)),
        durationMinutes: 90,
        priceSantim: 15000,
        capacity: 10,
        organizerId: host,
      })
      .returning({ id: database.schema.events.id });
    eventId = row.id;
    // A payment from a host who isn't approved for split payouts: all of it reached Meda.
    // Plus one refund still owed and one already made, which earn nobody anything.
    const payment = () => ({ txRef: `meda-${randomUUID().replaceAll("-", "")}`, eventId, amountSantim: 15000, spots: 1, medaFeeSantim: 750 });
    await database.db.insert(database.schema.payments).values([
      { ...payment(), status: "paid" },
      { ...payment(), status: "refund_due" },
      { ...payment(), status: "refunded" },
    ]);
  });

  test.afterAll(async () => {
    await database.db.delete(database.schema.hostPayouts).where(eq(database.schema.hostPayouts.eventId, eventId));
    await database.db.delete(database.schema.payments).where(eq(database.schema.payments.eventId, eventId));
    await database.db.delete(database.schema.events).where(eq(database.schema.events.id, eventId));
    await database.db.delete(database.schema.hostPayoutAccounts).where(eq(database.schema.hostPayoutAccounts.userId, host));
    await database.close();
  });

  test("shows a host their earnings, and takes their bank account", async ({ context, page }) => {
    await signInAs(context, { id: host, name: "Abebe Bikila", password: "abebe-password" });

    await page.goto(`/events/${eventId}/manage`);
    const money = await openSection(page, "Money");
    await expect(money).toContainText("Paid by guests150 ETB");
    await expect(money).toContainText("Meda's fee7.50 ETB");
    await expect(money).toContainText("Your share142.50 ETB");
    await expect(money).toContainText("Owed back to guests150 ETB");
    await expect(money).toContainText("Refunded to guests150 ETB");
    // Due 72 hours after the event ends (issue #82): it ends 08:30 on 9 January in Addis Ababa.
    await expect(money).toContainText(/Meda is holding 142\.50 ETB of your share and sends it to your bank account from .*12.*8:30.*, once the event has shown it took place\./);
    await money.getByRole("link", { name: "Add a bank account" }).click();

    const section = page.getByRole("region", { name: "Getting paid" });
    await expect(section).toContainText("Meda keeps 5% of each payment");
    await section.getByRole("combobox", { name: "Bank" }).selectOption({ label: "telebirr" });
    await section.getByRole("textbox", { name: "Name on the account" }).fill("Abebe Bikila");
    await section.getByRole("textbox", { name: "Account number" }).fill("12");
    // An unlocked phone isn't enough: the password is asked for every time (MED-45).
    await section.getByRole("button", { name: "Save bank account" }).click();
    await expect(section.getByLabel("Your Meda password", { exact: true })).toHaveAccessibleDescription(/Enter your password\./);
    await section.getByLabel("Your Meda password", { exact: true }).fill("not-the-password");
    await section.getByRole("button", { name: "Save bank account" }).click();
    await expect(toast(page, "That's not your current password.")).toBeVisible();
    await section.getByLabel("Your Meda password", { exact: true }).fill("abebe-password");
    await section.getByRole("button", { name: "Save bank account" }).click();
    await expect(section.getByRole("textbox", { name: "Account number" })).toHaveAccessibleDescription(/Enter the account number: 6 to 20 digits\./);

    await section.getByRole("textbox", { name: "Account number" }).fill("0911 234 567");
    await section.getByRole("button", { name: "Save bank account" }).click();
    await expect(section).toContainText("Paid to telebirr, account ending 4567");
    await expect(section).toContainText("Until Meda verifies you as a host, what guests pay stays with Meda");

    const [saved] = await database.db.select().from(database.schema.hostPayoutAccounts).where(eq(database.schema.hostPayoutAccounts.userId, host));
    expect(saved).toMatchObject({ bankCode: "855", accountLast4: "4567", accountName: "Abebe Bikila", replacedAt: null });

    await section.getByText("Use a different account").click();
    // The form for another account starts empty, password included.
    await section.getByRole("combobox", { name: "Bank" }).selectOption({ label: "telebirr" });
    await section.getByRole("textbox", { name: "Name on the account" }).fill("Abebe Bikila");
    await section.getByLabel("Your Meda password", { exact: true }).fill("abebe-password");
    await section.getByRole("textbox", { name: "Account number" }).fill("0911 000 111");
    await section.getByRole("button", { name: "Save bank account" }).click();
    await expect(section).toContainText("Paid to telebirr, account ending 0111");
    await expect(section).toContainText("This account is new, so Meda sends nothing to it until");
  });
});
