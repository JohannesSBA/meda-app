import type { Metadata } from "next";
import { Suspense } from "react";
import { resetPasswordAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { CodeForm } from "@/app/auth/_components/code-form";
import { PendingEmailIntro } from "@/app/auth/_components/pending-email-intro";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { getLocale } from "@/lib/i18n/server";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].resetPassword.metaTitle };
}

export default async function ResetPasswordPage() {
  const locale = await getLocale();
  const copy = AUTH_COPY[locale].resetPassword;
  return (
    <AuthShell locale={locale} title={copy.title} footer={<TextLink href={FORGOT_PASSWORD_PATH}>{copy.startOver}</TextLink>}>
      <Suspense fallback={null}>
        <PendingEmailIntro purpose="reset-password" template={copy.intro} startPath={FORGOT_PASSWORD_PATH} />
      </Suspense>
      <CodeForm
        action={resetPasswordAction}
        submitLabel={copy.submit}
        pendingLabel={copy.pending}
        withNewPassword
      />
    </AuthShell>
  );
}
