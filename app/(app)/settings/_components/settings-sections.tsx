import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { changePasswordAction, deleteAccountAction, updateNameAction } from "@/app/(app)/settings/actions";
import { DeleteAccountForm } from "@/app/(app)/settings/_components/delete-account-form";
import { NameForm } from "@/app/(app)/settings/_components/name-form";
import { PasswordForm } from "@/app/(app)/settings/_components/password-form";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { getLocale } from "@/lib/i18n/server";
import { LanguageChoice } from "@/app/_components/language-switch";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 border-t border-rule pt-6 md:grid-cols-[14rem_1fr] md:gap-8">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      <div className="grid max-w-xl gap-3">{children}</div>
    </section>
  );
}

/** Every account setting the signed-in person can change, one section each. */
export async function SettingsSections() {
  const [user, locale] = await Promise.all([getSignedInUser(), getLocale()]);
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);
  const copy = SETTINGS_COPY[locale];

  return (
    <div className="grid gap-8">
      <Section id="settings-name-title" title={copy.name.title}>
        <NameForm name={user.name} action={updateNameAction} />
      </Section>
      <Section id="settings-email-title" title={copy.email.title}>
        <p className="text-lg font-medium break-all">{user.email}</p>
        <p className="text-base text-muted">{copy.email.body}</p>
      </Section>
      <Section id="settings-password-title" title={copy.password.title}>
        <PasswordForm action={changePasswordAction} />
      </Section>
      <Section id="settings-language-title" title={copy.language.title}>
        <LanguageChoice locale={locale} label={copy.language.label} />
        <p className="text-base text-muted">{copy.language.body}</p>
      </Section>
      <Section id="settings-notifications-title" title={copy.notifications.title}>
        <p className="text-base text-muted">{copy.notifications.body}</p>
      </Section>
      <Section id="settings-delete-title" title={copy.delete.title}>
        <p className="text-base text-muted">{copy.delete.body}</p>
        <DeleteAccountForm action={deleteAccountAction} />
      </Section>
    </div>
  );
}
