import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openEmail } from "@/tests/support/browser/fake-mailbox";
import { signUp } from "@/tests/support/browser/sign-up";

test("the emailed code is easy to read on any screen (MED-68)", async ({ page, context }) => {
  const email = `reader-${randomUUID()}@example.com`;
  await page.goto("/auth/sign-up");
  await signUp(page, { name: "Tirunesh Dibaba", email, password: "first-password" });

  const inbox = await context.newPage();
  await openEmail(inbox, email, /is your Meda confirmation code$/);
  await expect(inbox.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
  await expect(inbox.getByText(/^\d{6}$/)).toBeVisible();
  await expect(inbox.getByRole("link", { name: "Contact Meda" })).toHaveAttribute("href", /\/contact$/);
  const { needed, shown } = await inbox.evaluate(() => ({ needed: document.documentElement.scrollWidth, shown: document.documentElement.clientWidth }));
  expect(needed).toBeLessThanOrEqual(shown);
});
