import type { Metadata } from "next";
import { Suspense } from "react";
import { signUpAction } from "@/app/auth/actions";
import { AuthForm } from "@/app/auth/_components/auth-form";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { SwitchLink } from "@/app/auth/_components/switch-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isSignUpOpen } from "@/lib/auth/sign-up-access";
import { getLocale } from "@/lib/i18n/server";
import { SIGN_IN_PATH } from "@/lib/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].signUp.metaTitle };
}

export default async function SignUpPage() {
  const [locale, isOpen] = await Promise.all([getLocale(), isSignUpOpen()]);
  const copy = AUTH_COPY[locale].signUp;
  return (
    <AuthShell
      locale={locale}
      title={copy.title}
      intro={isOpen ? copy.intro : copy.inviteOnlyIntro}
      footer={<SwitchLink prompt={copy.switchPrompt} label={copy.switchLink} href={SIGN_IN_PATH} />}
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <AuthForm mode="sign-up" action={signUpAction} />
    </AuthShell>
  );
}
