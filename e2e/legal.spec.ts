import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInAs } from "./session";

const footer = (page: import("@playwright/test").Page) => page.getByRole("navigation", { name: "Meda policies and contact" });

test("reaches the terms from the landing page's footer without an account", async ({ page }) => {
  await page.goto("/");
  await footer(page).getByRole("link", { name: "Terms" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1, name: "Terms and conditions" })).toBeVisible();
  await expect(page).toHaveTitle("Terms and conditions · Meda");
});

test("opens every policy page from the footer of an app screen", async ({ page }) => {
  const pages = [
    ["How Meda works", "How Meda works"],
    ["Privacy", "Privacy policy"],
    ["Security", "Security"],
    ["Contact", "Contact Meda"],
  ] as const;
  for (const [link, title] of pages) {
    await page.goto("/events");
    await footer(page).getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    // Each policy page has its own footer too.
    await expect(footer(page)).toBeVisible();
  }
});

test("jumps to a section from the contents", async ({ page }) => {
  await page.goto("/how-meda-works");
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Refunds" }).click();
  await expect(page).toHaveURL(/#refunds$/);
  await expect(page.getByRole("heading", { level: 2, name: "Refunds" })).toBeInViewport();
});

test("shows the footer on sign-in and to signed-in people", async ({ context, page }) => {
  await page.goto("/auth/sign-in");
  await expect(footer(page).getByRole("link", { name: "Privacy" })).toBeVisible();

  await signInAs(context, { id: `legal-${randomUUID()}`, name: "Footer Reader", email: "footer@example.com" });
  await page.goto("/dashboard");
  await expect(footer(page).getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
});
