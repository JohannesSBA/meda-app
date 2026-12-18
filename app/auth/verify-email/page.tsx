import type { Metadata } from "next";
import { Suspense } from "react";
import { verifyEmailAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { CodeForm } from "@/app/auth/_components/code-form";
import { PendingEmailIntro } from "@/app/auth/_components/pending-email-intro";
import { ResendCodeForm } from "@/app/auth/_components/resend-code-form";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { SIGN_UP_PATH } from "@/lib/auth/server";

const copy = AUTH_COPY.verifyEmail;

export const metadata: Metadata = { title: copy.metaTitle };

export default function VerifyEmailPage() {
  return (
    <AuthShell title={copy.title} footer={<TextLink href={SIGN_UP_PATH}>{copy.startOver}</TextLink>}>
      <Suspense fallback={null}>
        <PendingEmailIntro purpose="verify-email" template={copy.intro} startPath={SIGN_UP_PATH} />
      </Suspense>
      <CodeForm action={verifyEmailAction} submitLabel={copy.submit} pendingLabel={copy.pending} />
      <ResendCodeForm />
    </AuthShell>
  );
}
