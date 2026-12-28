import type { Locator, Page } from "@playwright/test";

/** Opens one line of an event's menu (MED-95), such as "Pictures", and returns that part of the screen. */
export async function openSection(page: Page, name: string): Promise<Locator> {
  const section = page.getByRole("region", { name, exact: true });
  await section.locator("summary").first().click();
  return section;
}

/** Opens a row of a list, such as a guest's booking. */
export const openRow = (row: Locator) => row.locator("summary").first().click();
