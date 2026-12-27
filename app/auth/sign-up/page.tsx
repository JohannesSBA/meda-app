import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteSteps } from "@/app/_components/invite-steps";
import { signUpAction } from "@/app/auth/actions";
import { AuthForm } from "@/app/auth/_components/auth-form";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { SwitchLink } from "@/app/auth/_components/switch-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isSignUpOpen } from "@/lib/auth/sign-up-access";
import { getLocale } from "@/lib/i18n/server";
import { INVITE_STEPS_COPY } from "@/lib/invite-steps-copy";
import { RETURN_PARAM } from "@/lib/auth/return-path";
import { SIGN_IN_PATH } from "@/lib/auth/server";
import { loadInviteOnTheWay } from "@/lib/organizations/service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: AUTH_COPY[await getLocale()].signUp.metaTitle };
}

/** Someone who comes from a partner's invite sees its name, their address and what is still to do (MED-85). */
export default async function SignUpPage({ searchParams }: PageProps<"/auth/sign-up">) {
  const [params, locale, isOpen] = await Promise.all([searchParams, getLocale(), isSignUpOpen()]);
  const returnTo = params[RETURN_PARAM];
  const invite = await loadInviteOnTheWay(typeof returnTo === "string" ? returnTo : null, new Date());
  const inviteCopy = INVITE_STEPS_COPY[locale];
  const copy = AUTH_COPY[locale].signUp;
  return (
    <AuthShell
      locale={locale}
      title={copy.title}
      steps={invite ? <InviteSteps current="account" locale={locale} /> : null}
      intro={invite ? inviteCopy.signUpIntro[invite.role === "owner" ? "owner" : "staff"](invite.organizationName) : isOpen ? copy.intro : copy.inviteOnlyIntro}
      footer={<SwitchLink prompt={copy.switchPrompt} label={copy.switchLink} href={SIGN_IN_PATH} />}
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <AuthForm mode="sign-up" invitedEmail={invite ? { address: invite.email, hint: inviteCopy.emailHint } : undefined} action={signUpAction} />
    </AuthShell>
  );
}
