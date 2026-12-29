import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { InviteSteps } from "@/app/_components/invite-steps";
import { verifyEmailAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { CodeForm } from "@/app/auth/_components/code-form";
import { PendingEmailIntro } from "@/app/auth/_components/pending-email-intro";
import { ResendCodeForm } from "@/app/auth/_components/resend-code-form";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { readReturnPath } from "@/lib/auth/return-cookie";
import { signInPathFor } from "@/lib/auth/return-path";
import { getLocale } from "@/lib/i18n/server";
import { SIGN_UP_PATH } from "@/lib/auth/server";
import { loadInviteOnTheWay } from "@/lib/organizations/service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].verifyEmail.metaTitle };
}

export default async function VerifyEmailPage() {
  const [locale, returnTo] = await Promise.all([getLocale(), readReturnPath()]);
  // The clock may only be read once there is a real request.
  await connection();
  const invite = await loadInviteOnTheWay(returnTo, new Date());
  const copy = AUTH_COPY[locale].verifyEmail;
  return (
    <AuthShell steps={invite ? <InviteSteps current="email" locale={locale} /> : null} locale={locale} title={copy.title} footer={<TextLink href={signInPathFor(SIGN_UP_PATH, returnTo)}>{copy.startOver}</TextLink>}>
      <Suspense fallback={null}>
        <PendingEmailIntro purpose="verify-email" template={copy.intro} startPath={SIGN_UP_PATH} />
      </Suspense>
      <CodeForm action={verifyEmailAction} submitLabel={copy.submit} pendingLabel={copy.pending} />
      <ResendCodeForm />
    </AuthShell>
  );
}
