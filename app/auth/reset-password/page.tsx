import type { Metadata } from "next";
import { Suspense } from "react";
import { resetPasswordAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { CodeForm } from "@/app/auth/_components/code-form";
import { PendingEmailIntro } from "@/app/auth/_components/pending-email-intro";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/server";

const copy = AUTH_COPY.resetPassword;

export const metadata: Metadata = { title: copy.metaTitle };

export default function ResetPasswordPage() {
  return (
    <AuthShell title={copy.title} footer={<TextLink href={FORGOT_PASSWORD_PATH}>{copy.startOver}</TextLink>}>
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
