import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { and, eq, like } from "drizzle-orm";
import { addPeople, person } from "@/tests/support/test-people";
import { hashInviteCode } from "@/lib/organizations/invite-code";
import { openTestDatabase } from "@/tests/support/browser/database";
import { readEmail } from "@/tests/support/browser/fake-mailbox";
import { withFlagToItself } from "@/tests/support/browser/feature-flags";
import { signInAs } from "@/tests/support/browser/session";
import { confirmEmail, signUp } from "@/tests/support/browser/sign-up";
import { latestToast, toast } from "@/tests/support/browser/toasts";

/**
 * Staff invites from the email to the workspace, and everyone an invite turns away (MED-26).
 * The owner's invite is in partners.spec.ts, as part of setting up a partner.
 */
test.describe("partner invites", () => {
  const database = openTestDatabase();
  test.afterAll(() => database.close());

  const DAY = 24 * 60 * 60 * 1000;

  async function addPartner() {
    const { db, schema } = database;
    const tag = randomUUID().slice(0, 8);
    const name = `Pitch ${tag}`;
    const [{ id }] = await db.insert(schema.organizations).values({ name, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
    return { id, name, tag };
  }

  async function removePartner({ id, tag }: { id: string; tag: string }) {
    const { db, schema } = database;
    await db.delete(schema.organizations).where(eq(schema.organizations.id, id));
    await db.delete(schema.users).where(like(schema.users.email, `%-${tag}@example.com`));
  }

  /** The step of the way in that the screen marks as the current one (MED-85). */
  const steps = (page: Page) => page.getByRole("list", { name: "Your invite" }).locator("[aria-current=step]");

  const isMember = async (organizationId: string, email: string) => {
    const { db, schema } = database;
    const rows = await db
      .select({ role: schema.organizationMembers.role })
      .from(schema.organizationMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.organizationMembers.userId))
      .where(and(eq(schema.organizationMembers.organizationId, organizationId), eq(schema.users.email, email)));
    return rows.length === 1;
  };

  test("the owner invites staff, who sign up from the email and join", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    const owner = person(`owner-${partner.tag}`, "Sara Owner");
    await addPeople(db, owner);
    await db.insert(schema.organizationMembers).values({ userId: owner.id, organizationId: partner.id, role: "owner" });
    const email = `staff-${partner.tag}@example.com`;

    await withFlagToItself(database, "partner_workspace", async () => {
      await db.update(schema.featureFlags).set({ enabled: true }).where(eq(schema.featureFlags.key, "partner_workspace"));
      const ownerContext = await browser.newContext();
      await signInAs(ownerContext, owner);
      const ownerPage = await ownerContext.newPage();
      await ownerPage.goto("/partner/settings/team");
      await ownerPage.getByLabel("Staff member's email").fill(email);
      await ownerPage.getByRole("button", { name: "Send invite" }).click();
      await expect(ownerPage.getByText("Choose a role.")).toBeVisible();
      await expect(ownerPage.getByLabel("Staff member's email")).toHaveValue(email);
      await ownerPage.getByRole("radio", { name: "Receptionist" }).check();
      await ownerPage.getByRole("button", { name: "Send invite" }).click();
      await expect(toast(ownerPage, `Invite sent to ${email}.`)).toBeVisible();

      const link = (await readEmail(email, new RegExp(`^Join ${partner.name} on Meda$`))).match(/https?:\/\/\S+/)?.[0] ?? "";
      const staffContext = await browser.newContext();
      const staff = await staffContext.newPage();
      await staff.goto(link);
      await expect(staff.getByRole("heading", { name: `Join ${partner.name} on Meda` })).toBeVisible();
      await expect(staff.getByText(/Your role: Receptionist\./)).toBeVisible();
      await staff.getByRole("link", { name: "Create account" }).click();
      await expect(staff.getByText(`This is the account you'll work at ${partner.name} with.`)).toBeVisible();
      await expect(staff.getByLabel("Email")).toHaveValue(email);
      await expect(steps(staff)).toHaveText(/Create your account/);
      await signUp(staff, { name: "Dawit Staff", email, password: "staff-password" });

      await expect(steps(staff)).toHaveText(/Confirm your email/);

      // Without the code they aren't in: the link still asks them to sign up or sign in.
      await staff.goto(link);
      await expect(staff.getByRole("link", { name: "Create account" })).toBeVisible();
      await expect(staff.getByRole("button", { name: "Accept invite" })).toHaveCount(0);
      await staff.getByRole("main").getByRole("link", { name: "Sign in" }).click();
      await staff.getByLabel("Email").fill(email);
      await staff.getByLabel("Password", { exact: true }).fill("staff-password");
      await staff.getByRole("button", { name: "Sign in" }).click();
      await expect(staff).toHaveURL(/\/auth\/verify-email$/);
      expect(await isMember(partner.id, email)).toBe(false);

      await confirmEmail(staff, email);
      await expect(staff).toHaveURL(link);
      await expect(steps(staff)).toHaveText(/Accept the invite/);
      await staff.getByRole("button", { name: "Accept invite" }).click();
      await expect(staff).toHaveURL(/\/partner$/);
      await expect(staff.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
      await ownerPage.reload();
      await expect(ownerPage.getByRole("button", { name: "Remove Dawit Staff", includeHidden: true })).toHaveCount(1);

      // The link is spent.
      const visitor = await browser.newContext();
      const visitorPage = await visitor.newPage();
      await visitorPage.goto(link);
      await expect(visitorPage.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
      for (const context of [ownerContext, staffContext, visitor]) await context.close();
    });
    await removePartner(partner);
  });

  test("turns away another address, an older account and an expired invite", async ({ browser }) => {
    test.slow();
    const { db, schema } = database;
    const partner = await addPartner();
    const invite = async (who: string, dates: Partial<typeof schema.organizationInvites.$inferInsert> = {}) => {
      const email = `${who}-${partner.tag}@example.com`;
      const code = `e2e-${randomUUID()}`;
      await db
        .insert(schema.organizationInvites)
        .values({ organizationId: partner.id, email, role: "manager", codeHash: hashInviteCode(code), createdAt: new Date(Date.now() - DAY), expiresAt: new Date(Date.now() + DAY), ...dates });
      return { email, path: `/partner-invite/${code}` };
    };
    const open = async (email: string, path: string) => {
      const context = await browser.newContext();
      await signInAs(context, { name: "Haile Gebrselassie", email });
      const page = await context.newPage();
      await page.goto(path);
      return { page, close: () => context.close() };
    };
    const expectRefused = async (page: Page, title: string) => {
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole("button", { name: "Accept invite" })).toHaveCount(0);
    };

    await withFlagToItself(database, "partner_workspace", async () => {
      await db.update(schema.featureFlags).set({ enabled: true }).where(eq(schema.featureFlags.key, "partner_workspace"));

      const invited = await invite("invited");
      const stranger = await open(`stranger-${partner.tag}@example.com`, invited.path);
      await expectRefused(stranger.page, "This invite is for another address");
      await expect(stranger.page.getByText(`It was sent to ${invited.email}`)).toBeVisible();
      await stranger.close();

      const older = await open(`older-${partner.tag}@example.com`, "/dashboard");
      const tooLate = await invite("older", { createdAt: new Date(Date.now() + 60_000) });
      await older.page.goto(tooLate.path);
      await expectRefused(older.page, "This account can't become a partner account");
      await older.close();

      const lapsed = await invite("lapsed", { expiresAt: new Date(Date.now() - 60_000) });
      const late = await open(lapsed.email, lapsed.path);
      await expectRefused(late.page, "This invite has expired");
      await late.close();

      // Still good when the page opened, expired by the time they accept.
      const slow = await open(invited.email, invited.path);
      await expect(slow.page.getByRole("button", { name: "Accept invite" })).toBeVisible();
      await db.update(schema.organizationInvites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.organizationInvites.email, invited.email));
      await slow.page.getByRole("button", { name: "Accept invite" }).click();
      await expect(latestToast(slow.page)).toHaveText("This invite has expired. Ask whoever invited you for a new one.");
      await slow.close();
      expect(await db.$count(schema.organizationMembers, eq(schema.organizationMembers.organizationId, partner.id))).toBe(0);
    });
    await removePartner(partner);
  });
});
