import type { Metadata } from "next";
import { Suspense } from "react";
import { requestPasswordResetAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { EmailForm } from "@/app/auth/_components/email-form";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { getLocale } from "@/lib/i18n/server";
import { SIGN_IN_PATH } from "@/lib/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].forgotPassword.metaTitle };
}

export default async function ForgotPasswordPage() {
  const locale = await getLocale();
  const copy = AUTH_COPY[locale].forgotPassword;
  return (
    <AuthShell
      locale={locale}
      title={copy.title}
      intro={copy.intro}
      footer={<TextLink href={SIGN_IN_PATH}>{copy.backToSignIn}</TextLink>}
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <EmailForm action={requestPasswordResetAction} submitLabel={copy.submit} pendingLabel={copy.pending} />
    </AuthShell>
  );
}
