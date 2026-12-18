import type { Metadata } from "next";
import { Suspense } from "react";
import { verifyEmailAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { CodeForm } from "@/app/auth/_components/code-form";
import { PendingEmailIntro } from "@/app/auth/_components/pending-email-intro";
import { ResendCodeForm } from "@/app/auth/_components/resend-code-form";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { getLocale } from "@/lib/i18n/server";
import { SIGN_UP_PATH } from "@/lib/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].verifyEmail.metaTitle };
}

export default async function VerifyEmailPage() {
  const locale = await getLocale();
  const copy = AUTH_COPY[locale].verifyEmail;
  return (
    <AuthShell locale={locale} title={copy.title} footer={<TextLink href={SIGN_UP_PATH}>{copy.startOver}</TextLink>}>
      <Suspense fallback={null}>
        <PendingEmailIntro purpose="verify-email" template={copy.intro} startPath={SIGN_UP_PATH} />
      </Suspense>
      <CodeForm action={verifyEmailAction} submitLabel={copy.submit} pendingLabel={copy.pending} />
      <ResendCodeForm />
    </AuthShell>
  );
}
