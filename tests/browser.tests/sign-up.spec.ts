import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "@/tests/support/browser/database";
import { signInAs } from "@/tests/support/browser/session";
import { confirmEmail, readCode, signUp } from "@/tests/support/browser/sign-up";
import { latestToast, toast } from "@/tests/support/browser/toasts";

/** Real accounts from the first form to a new password, with the codes read from the emails (MED-26). */
const database = openTestDatabase();
test.afterAll(() => database.close());

const alert = (page: Page) => latestToast(page);

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("signs up, confirms the email, signs out, resets the password and signs in", async ({ page, browser }) => {
  test.slow();
  const { users } = database.schema;
  const email = `new-${randomUUID()}@example.com`;
  const person = { name: "Tirunesh Dibaba", email, password: "first-password" };

  // They were on their way to a page, so that's where they end up.
  await page.goto("/my-events?page=2");
  await page.getByRole("link", { name: "Create an account" }).click();
  await signUp(page, person);
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(alert(page)).toHaveText("That code is wrong or has expired. Check the latest email or send a new code.");
  await confirmEmail(page, email);
  await expect(page).toHaveURL(/\/my-events\?page=2$/);
  const [account] = await database.db.select().from(users).where(eq(users.email, email));
  expect(account).toMatchObject({ name: person.name, emailVerified: true });

  await page.getByRole("button", { name: "Open your account menu" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);

  // The same address can't sign up twice.
  await page.goto("/auth/sign-up");
  await page.getByLabel("Your name").fill("Someone Else");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("another-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(alert(page)).toHaveText("There's already an account with that email. Sign in instead.");

  // A new password also signs out the phone they left signed in.
  const phone = await browser.newContext();
  await signInAs(phone, account);
  await page.goto("/auth/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // The sign-in form has an Email field too.
  await expect(page).toHaveURL(/\/auth\/forgot-password$/);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page).toHaveURL(/\/auth\/reset-password$/);
  await page.getByLabel("6-digit code").fill(await readCode(email, "password reset"));
  await page.getByLabel("New password").fill("second-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(toast(page, "Your password has been changed. Sign in with the new one.")).toBeVisible();
  const phonePage = await phone.newPage();
  await phonePage.goto("/dashboard");
  await expect(phonePage).toHaveURL(/\/auth\/sign-in/);
  await phone.close();

  await signIn(page, email, person.password);
  await expect(alert(page)).toHaveText("That email and password don't match. Try again.");
  await signIn(page, email, "second-password");
  await expect(page).toHaveURL(/\/dashboard$/);

  await database.db.delete(users).where(eq(users.email, email));
});
