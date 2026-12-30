import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { totpCode } from "@/tests/support/test-totp";
import { E2E_ADMIN_ID, openTestDatabase } from "@/tests/support/browser/database";
import { withFlagToItself } from "@/tests/support/browser/feature-flags";
import { logOut, openRow, openSection } from "@/tests/support/browser/menu-sections";
import { countSessions, signInAs } from "@/tests/support/browser/session";
import { latestToast, toast } from "@/tests/support/browser/toasts";

const database = openTestDatabase();
test.afterAll(() => database.close());

const PASSWORD = "marathon-1960";

/** An account with a password. Confirmed, unless the test says otherwise. */
async function addAccount({ emailVerified = true } = {}) {
  const { users, accounts } = database.schema;
  const id = randomUUID();
  const person = { id, name: `Abebe ${id.slice(0, 8)}`, email: `${id}@example.com` };
  await database.db.insert(users).values({ ...person, emailVerified });
  await database.db.insert(accounts).values({ id, userId: id, providerId: "credential", accountId: id, password: await hashPassword(PASSWORD) });
  return person;
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const alert = (page: Page) => latestToast(page);

test("signs in with a password, goes back to the page asked for, and signs out for good", async ({ context, page }) => {
  const person = await addAccount();
  await page.goto("/my-groups");
  await signIn(page, person.email, "not-the-password");
  await expect(alert(page)).toHaveText("That email and password don't match. Try again.");
  expect(await countSessions(person.id)).toBe(0);

  await signIn(page, person.email.toUpperCase());
  await expect(page).toHaveURL(/\/my-groups$/);
  const cookie = (await context.cookies()).find(({ name }) => name === "meda.session_token");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await logOut(page);
  await expect(page).toHaveURL(/\/$/);
  expect(await countSessions(person.id)).toBe(0);

  // The old cookie, put back by hand, opens nothing.
  if (cookie) await context.addCookies([cookie]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});

test("signs in when the form is sent before the page's scripts have loaded", async ({ page }) => {
  const person = await addAccount();
  await page.route("**/_next/static/**/*.js*", (route) => route.abort());
  await page.goto("/auth/sign-in");
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("signing in again goes to the dashboard, not to a page from the menu", async ({ page }) => {
  const person = await addAccount();
  await page.goto("/auth/sign-in?next=%2Fmy-groups");
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/my-groups$/);
  await logOut(page);
  await expect(page).toHaveURL(/\/$/);

  // Next loads the menu's links ahead of time, like this, which mustn't count as opening them (MED-52).
  await page.request.get("/settings");
  await page.goto("/auth/sign-in");
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("signing in on another site's link stays on Meda", async ({ page }) => {
  const person = await addAccount();
  await page.goto("/auth/sign-in?next=https%3A%2F%2Fevil.example%2F");
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("sends someone who never confirmed their email to the code screen", async ({ page }) => {
  const person = await addAccount({ emailVerified: false });
  await page.goto("/auth/sign-in");
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/auth\/verify-email$/);
  expect(await countSessions(person.id)).toBe(0);

  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(alert(page)).toHaveText("That code is wrong or has expired. Check the latest email or send a new code.");
});

test("stops guessing at one account, except for a browser its owner signed in from before", async ({ browser, page }) => {
  const person = await addAccount();
  const ownPhone = await browser.newContext();
  const ownPage = await ownPhone.newPage();
  await ownPage.goto("/auth/sign-in");
  await signIn(ownPage, person.email);
  await expect(ownPage).toHaveURL(/\/dashboard$/);
  await ownPhone.clearCookies({ name: /session/ });

  await page.goto("/auth/sign-in");
  for (let tries = 0; tries < 10; tries += 1) {
    await signIn(page, person.email, `guess-number-${tries}`);
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    await expect(alert(page)).toHaveText("That email and password don't match. Try again.");
  }
  await signIn(page, person.email);
  await expect(alert(page)).toHaveText(/^Too many tries\. Wait \d+ minutes, then try again\.$/);

  await ownPage.goto("/auth/sign-in");
  await signIn(ownPage, person.email);
  await expect(ownPage).toHaveURL(/\/dashboard$/);
  await ownPhone.close();
});

test("a new password signs out the person's other devices", async ({ browser, page }) => {
  const person = await addAccount();
  const phone = await browser.newContext();
  await signInAs(phone, person);
  await page.goto("/auth/sign-in?next=%2Fsettings");
  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/settings$/);

  await openSection(page, "Password");
  await page.getByLabel("Current password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill("a-newer-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(toast(page, "Password changed. Your other devices are signed out.")).toBeVisible();
  expect(await countSessions(person.id)).toBe(1);
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /^Notifications/ })).toBeVisible();

  const phonePage = await phone.newPage();
  await phonePage.goto("/dashboard");
  await expect(phonePage).toHaveURL(/\/auth\/sign-in/);
  await phone.close();
});

/** Signs in through the form in a browser of its own, and answers its page once that is done. */
async function signInOn(browser: Browser, email: string, userAgent: string) {
  const page = await (await browser.newContext({ userAgent })).newPage();
  await page.goto("/auth/sign-in?next=/partner/settings/devices");
  await signIn(page, email);
  await page.waitForURL((url) => ["/auth/device-limit", "/partner/settings/devices"].includes(url.pathname));
  return page;
}

test("a partner's team stays within three devices, and the owner can sign staff out (MED-43)", async ({ browser }) => {
  const { db, schema } = database;
  const [owner, staff] = [await addAccount(), await addAccount()];
  const [{ id: organizationId }] = await db.insert(schema.organizations).values({ name: `Pitch ${owner.id}`, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
  await db.insert(schema.organizationMembers).values([{ userId: owner.id, organizationId, role: "owner" }, { userId: staff.id, organizationId, role: "manager" }]);
  const phone = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
  const laptop = "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0";

  // Signed in an hour ago and quiet since.
  const quiet = await browser.newContext();
  await signInAs(quiet, { ...owner, hoursAgo: 1 });
  await db.update(schema.sessions).set({ device: "tablet-safari", lastSeenAt: new Date(Date.now() - 60 * 60_000) }).where(eq(schema.sessions.userId, owner.id));

  await signInOn(browser, owner.email, phone);
  await signInOn(browser, owner.email, phone);
  const fourth = await signInOn(browser, owner.email, laptop);
  await expect(fourth.getByRole("heading", { name: "You're signed in here" })).toBeVisible();
  await expect(fourth.getByRole("main").getByRole("listitem")).toHaveText("Tablet, Safari");
  const old = await quiet.newPage();
  await old.goto("/dashboard");
  await expect(old).toHaveURL(/\/auth\/sign-in/);

  await fourth.getByRole("link", { name: "Continue" }).click();
  const devices = fourth.getByRole("region", { name: "Where you're signed in" });
  await expect(devices.getByRole("listitem")).toHaveCount(3);
  await expect(devices.getByRole("listitem").filter({ hasText: "This device" })).toContainText("Computer, Firefox");
  await devices.getByRole("button", { name: /^Sign out Phone, Chrome/ }).first().click();
  await expect(toast(fourth, "Signed out.")).toBeVisible();
  await expect(devices.getByRole("listitem")).toHaveCount(2);
  expect(await countSessions(owner.id)).toBe(2);

  // Four sign-ins at the same moment can't get around the limit.
  await Promise.all([1, 2, 3, 4].map(() => signInOn(browser, staff.email, phone)));
  expect(await countSessions(staff.id)).toBe(3);
  await fourth.goto("/partner/settings/team");
  await openRow(fourth.getByRole("listitem").filter({ hasText: staff.email }));
  await fourth.getByRole("button", { name: `Sign ${staff.name} out everywhere` }).click();
  await expect(toast(fourth, "Signed out on all their devices.")).toBeVisible();
  expect(await countSessions(staff.id)).toBe(0);
  expect(await countSessions(owner.id)).toBe(2);
});

test("deletes the account only with the right password", async ({ page }) => {
  const person = await addAccount();
  const { users } = database.schema;
  await page.goto("/auth/sign-in?next=%2Fsettings");
  await signIn(page, person.email);
  await openSection(page, "Delete your account");
  const remove = async (password: string) => {
    await page.getByLabel("Your password", { exact: true }).fill(password);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Delete my account" }).click();
  };
  await remove("not-the-password");
  await expect(alert(page)).toHaveText("That's not your current password.");
  expect(await database.db.$count(users, eq(users.id, person.id))).toBe(1);

  await remove(PASSWORD);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sign in" })).toBeVisible();
  expect(await database.db.$count(users, eq(users.id, person.id))).toBe(0);
});

test("an admin views Meda as someone and gets their own account back, and a ban ends the person's session", async ({ browser, page, context }) => {
  const person = await addAccount();
  const theirs = await browser.newContext();
  await signInAs(theirs, person);
  const theirPage = await theirs.newPage();
  await theirPage.goto("/dashboard");
  await expect(theirPage.getByRole("link", { name: /^Notifications/ })).toBeVisible();

  await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
  const search = `/admin?q=${encodeURIComponent(person.name)}`;
  await page.goto(search);
  await openRow(page.getByRole("listitem", { name: person.name }));
  await page.getByRole("button", { name: `View Meda as ${person.name}` }).click();
  const banner = page.getByRole("region", { name: "Viewing as someone else" });
  await expect(banner).toContainText(`You're viewing Meda as ${person.name}.`);
  await banner.getByRole("button", { name: "Stop viewing" }).click();
  // The message is a toast, which takes ?notice= back out of the address (issue #102).
  await expect(toast(page, "You're back in your own account.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(banner).toHaveCount(0);

  await page.goto(search);
  const row = page.getByRole("listitem", { name: person.name });
  await openRow(row);
  await row.getByText("Ban", { exact: true }).click();
  await row.getByLabel("Reason").first().fill("Fake events");
  await row.getByRole("button", { name: /^Ban/ }).click();
  await expect(toast(page, "Account banned. They have been signed out.")).toBeVisible();
  expect(await countSessions(person.id)).toBe(0);
  await theirPage.goto("/dashboard");
  await expect(theirPage).toHaveURL(/\/auth\/sign-in/);
  await signIn(theirPage, person.email);
  await expect(alert(theirPage)).toContainText("This account has been banned from Meda.");
  await theirs.close();
});

test("an admin with only a password reaches no admin screen until the second step is on, and a backup code works once (MED-44)", async ({ browser, page }) => {
  const admin = await addAccount();
  const { users } = database.schema;
  await database.db.update(users).set({ role: "admin" }).where(eq(users.id, admin.id));
  await page.goto("/auth/sign-in");
  await signIn(page, admin.email);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/admin/payouts");
  await expect(page).toHaveURL(/\/auth\/second-step\/set-up$/);

  await page.getByLabel("Your password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Start" }).click();
  const key = await page.getByLabel("Or type this key into the app").inputValue();
  await page.getByLabel("6-digit code the app shows").fill(totpCode(key));
  await page.getByRole("button", { name: "Turn on" }).click();
  const backupCode = await page.getByRole("listitem").filter({ hasText: /^[a-z2-9]{5}-[a-z2-9]{5}$/ }).first().innerText();
  await page.getByRole("link", { name: "I've saved them" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  /** A fresh browser with the right password, waiting for the code. */
  async function atSecondStep() {
    const fresh = await (await browser.newContext()).newPage();
    await fresh.goto("/my-groups");
    await signIn(fresh, admin.email);
    await expect(fresh).toHaveURL(/\/auth\/second-step$/);
    return fresh;
  }
  const typeCode = async (on: Page, code: string) => {
    await on.getByLabel("Code").fill(code);
    await on.getByRole("button", { name: "Sign in" }).click();
  };

  const phone = await atSecondStep();
  await phone.goto("/admin");
  await expect(phone.getByText("This page could not be found.")).toBeVisible();
  await phone.goto("/auth/second-step");
  await typeCode(phone, "zzzzz-zzzzz");
  await expect(alert(phone)).toBeVisible();
  await typeCode(phone, backupCode);
  await expect(phone).toHaveURL(/\/my-groups$/);
  await phone.goto("/admin");
  await expect(phone.getByRole("heading", { name: "Admin", exact: true })).toBeVisible();

  const laptop = await atSecondStep();
  await typeCode(laptop, backupCode);
  await expect(alert(laptop)).toBeVisible();
  await typeCode(laptop, totpCode(key));
  // An admin's third device signs out the quietest one (MED-43).
  await expect(laptop).toHaveURL(/\/auth\/device-limit\?/);
  await phone.context().close();
  await laptop.context().close();
});

test("a partner's owner is asked for the second step and can say not now (MED-44)", async ({ context, page }) => {
  test.slow();
  const { db, schema } = database;
  const owner = await addAccount();
  const [{ id: organizationId }] = await db.insert(schema.organizations).values({ name: `Pitch ${owner.id}`, dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: schema.organizations.id });
  await db.insert(schema.organizationMembers).values({ userId: owner.id, organizationId, role: "owner" });
  // With the setup wizard off: with it on, the card is a line in the list of what's left (partner-setup.spec.ts).
  await withFlagToItself(database, "partner_onboarding", async () => {
    await signInAs(context, owner);
    await page.goto("/partner");
    const ask = page.getByRole("region", { name: "Protect your partner account" });
    await expect(ask.getByRole("link", { name: "Set it up" })).toHaveAttribute("href", "/auth/second-step/set-up");
    await ask.getByRole("button", { name: "Not now" }).click();
    await expect(ask).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(ask).toHaveCount(0);
  });
});

test("a guessing attack is counted for admins without the email it was aimed at (MED-47)", async ({ context, page }) => {
  const person = await addAccount();
  const { securityEvents } = database.schema;
  const refusals = () => database.db.select().from(securityEvents).where(eq(securityEvents.userId, person.id));
  await page.goto("/auth/sign-in");
  for (let tries = 0; tries < 12; tries += 1) {
    await signIn(page, person.email, `guess-number-${tries}`);
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    await expect(alert(page)).toHaveText(tries < 10 ? "That email and password don't match. Try again." : /Too many tries/);
  }
  await expect.poll(async () => (await refusals())[0]).toMatchObject({ kind: "refused", limit: "signIn", times: 2 });

  await signInAs(context, { id: E2E_ADMIN_ID, name: "Meda Owner" });
  await page.goto("/admin");
  await page.getByRole("region", { name: "Look after" }).getByRole("link", { name: "Security" }).click();
  await expect(page.getByRole("region", { name: "Refused tries" }).getByRole("listitem").filter({ hasText: "Signing in" }).first()).toContainText("Busiest hour");
  await expect(page.getByRole("main")).not.toContainText(person.email);
});
