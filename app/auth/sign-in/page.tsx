import type { Metadata } from "next";
import { Suspense } from "react";
import { signInAction } from "@/app/auth/actions";
import { AuthForm } from "@/app/auth/_components/auth-form";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { PasswordChangedNotice } from "@/app/auth/_components/password-changed-notice";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { SwitchLink } from "@/app/auth/_components/switch-link";
import { ReturnPathLink } from "@/app/auth/_components/return-path";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isSignUpOpen } from "@/lib/auth/sign-up-access";
import { getLocale } from "@/lib/i18n/server";
import { FORGOT_PASSWORD_PATH, SIGN_UP_PATH } from "@/lib/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].signIn.metaTitle };
}

export default async function SignInPage({ searchParams }: PageProps<"/auth/sign-in">) {
  const [locale, isOpen] = await Promise.all([getLocale(), isSignUpOpen()]);
  const copy = AUTH_COPY[locale].signIn;
  return (
    <AuthShell
      locale={locale}
      title={copy.title}
      intro={copy.intro}
      footer={<SwitchLink prompt={isOpen ? copy.switchPrompt : copy.invitedPrompt} label={copy.switchLink} href={SIGN_UP_PATH} />}
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
        <PasswordChangedNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm mode="sign-in" action={signInAction} />
      <p className="-mt-3">
        <ReturnPathLink href={FORGOT_PASSWORD_PATH}>{copy.forgotLink}</ReturnPathLink>
      </p>
    </AuthShell>
  );
}
