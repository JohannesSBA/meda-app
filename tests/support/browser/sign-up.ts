import { expect, type Page } from "@playwright/test";
import { readEmail } from "./fake-mailbox";

type NewAccount = { name: string; email: string; password: string };

/** Fills in the sign-up form that is open, up to the screen that asks for the emailed code. */
export async function signUp(page: Page, { name, email, password }: NewAccount): Promise<void> {
  await expect(page).toHaveURL(/\/auth\/sign-up/);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/auth\/verify-email$/);
}

/** The 6-digit code in the newest email of this kind. */
export async function readCode(email: string, kind: "confirmation" | "password reset"): Promise<string> {
  const text = await readEmail(email, new RegExp(`is your Meda ${kind} code$`));
  return text.match(/^\d{6}$/m)?.[0] ?? "";
}

/** Types the emailed code on the screen `signUp` ends on, which signs the person in. */
export async function confirmEmail(page: Page, email: string): Promise<void> {
  await page.getByLabel("6-digit code").fill(await readCode(email, "confirmation"));
  await page.getByRole("button", { name: "Confirm email" }).click();
}
