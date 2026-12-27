import type { Page } from "@playwright/test";

/**
 * The visible toast stack (issue #102). Each message is also in a hidden live region for screen
 * readers, so a plain getByText finds it twice: look for messages here instead.
 */
export const toasts = (page: Page) => page.getByRole("region", { name: /^(Messages|መልዕክቶች)$/ }).getByRole("listitem");

/** The newest toast. */
export const latestToast = (page: Page) => toasts(page).first();

/** The toast that says this. */
export const toast = (page: Page, text: string | RegExp) => toasts(page).filter({ hasText: text });
