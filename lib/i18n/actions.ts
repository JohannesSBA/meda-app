"use server";

import { cookies } from "next/headers";
import { withErrorReporting } from "@/lib/errors";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/lib/i18n/locales";

/**
 * The language switch's action: remembers the chosen language in a cookie. Setting a cookie in a
 * Server Action re-renders the current page, so it switches in place. Works without JavaScript.
 */
export const setLocaleAction = withErrorReporting(
  { operation: "i18n.set_locale" },
  async (formData: FormData): Promise<void> => {
    const locale = formData.get("locale");
    if (!isLocale(locale)) return;
    (await cookies()).set(LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: LOCALE_COOKIE_MAX_AGE,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });
  },
);
