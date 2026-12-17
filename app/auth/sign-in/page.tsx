import type { Metadata } from "next";
import { Suspense } from "react";
import { signInAction } from "@/app/auth/actions";
import { AuthForm } from "@/app/auth/_components/auth-form";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { PasswordChangedNotice } from "@/app/auth/_components/password-changed-notice";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { SwitchLink } from "@/app/auth/_components/switch-link";
import { TextLink } from "@/app/auth/_components/text-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { FORGOT_PASSWORD_PATH, SIGN_UP_PATH } from "@/lib/auth/server";

const copy = AUTH_COPY.signIn;

export const metadata: Metadata = { title: copy.metaTitle };

export default function SignInPage({ searchParams }: PageProps<"/auth/sign-in">) {
  return (
    <AuthShell
      title={copy.title}
      intro={copy.intro}
      footer={<SwitchLink prompt={copy.switchPrompt} label={copy.switchLink} href={SIGN_UP_PATH} />}
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
        <PasswordChangedNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm mode="sign-in" action={signInAction} />
      <p className="-mt-3">
        <TextLink href={FORGOT_PASSWORD_PATH}>{copy.forgotLink}</TextLink>
      </p>
    </AuthShell>
  );
}
