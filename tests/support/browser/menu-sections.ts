import { expect, type Locator, type Page } from "@playwright/test";

/** Whether the phone's bottom bar shows, instead of the header's search and account menu. */
export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

/** Logs out where people find it: at the end of the profile on a phone, in the account menu on a computer. */
export async function logOut(page: Page): Promise<void> {
  if (isPhone(page)) await page.getByRole("navigation", { name: "Main pages" }).getByRole("link", { name: "Profile" }).click();
  else await page.getByRole("button", { name: "Open your account menu" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
}

/** Opens one line of an event's menu (MED-95), such as "Pictures", and returns that part of the screen. */
export async function openSection(page: Page, name: string): Promise<Locator> {
  const section = page.getByRole("region", { name, exact: true });
  await openRow(section);
  return section;
}

/** Opens a row of a list, such as a guest's booking, unless it already is: the only row of an admin list starts open. */
export async function openRow(row: Locator): Promise<void> {
  await expect(row).toBeVisible();
  const isOpen = await row.locator("details").first().evaluate((element: HTMLDetailsElement) => element.open);
  if (!isOpen) await row.locator("summary").first().click();
}
