import type { Metadata } from "next";
import { Suspense } from "react";
import { signUpAction } from "@/app/auth/actions";
import { AuthForm } from "@/app/auth/_components/auth-form";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { SwitchLink } from "@/app/auth/_components/switch-link";
import { AUTH_COPY } from "@/lib/auth/copy";
import { SIGN_IN_PATH } from "@/lib/auth/server";

const copy = AUTH_COPY.signUp;

export const metadata: Metadata = { title: copy.metaTitle };

export default function SignUpPage() {
  return (
    <AuthShell
      title={copy.title}
      intro={copy.intro}
      footer={<SwitchLink prompt={copy.switchPrompt} label={copy.switchLink} href={SIGN_IN_PATH} />}
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <AuthForm mode="sign-up" action={signUpAction} />
    </AuthShell>
  );
}
