"use server";

import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isExpectedAuthError, messageForAuthError } from "@/lib/auth/forms";
import { confirmRecentPassword } from "@/lib/auth/recent-password";
import { getSignedInSession } from "@/lib/auth/server";
import { reportError, withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";

export type ConfirmPasswordState = { confirmed: true } | { error: string; field?: string } | null;

/** Checks an admin's password, so the steps that need it work for a while (MED-45). Anyone else gets the admin 404. */
export const confirmPasswordAction = withErrorReporting(
  { operation: "admin.confirm_password" },
  async (_previous: ConfirmPasswordState, formData: FormData): Promise<ConfirmPasswordState> => {
    const session = await getSignedInSession();
    if (!session || session.impersonatedBy || !(await isAdmin(session.user.id))) notFound();
    const locale = await getLocale();
    const password = formData.get("password");
    if (typeof password !== "string" || !password) return { error: AUTH_COPY[locale].errors.passwordRequired, field: "password" };

    const confirmed = await confirmRecentPassword(session, password, new Date());
    if (!confirmed.ok) {
      if (!isExpectedAuthError(confirmed)) {
        const { code, status } = confirmed;
        await reportError(new Error(`Better Auth confirm_password failed: ${code ?? "no code"}`), { operation: "admin.confirm_password", userId: session.user.id, details: { code, status } });
      }
      return { error: messageForAuthError(confirmed, locale) };
    }
    refresh();
    return { confirmed: true };
  },
);
