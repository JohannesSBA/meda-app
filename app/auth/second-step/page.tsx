import type { Metadata } from "next";
import { Suspense } from "react";
import { secondStepAction } from "@/app/auth/actions";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { TextLink } from "@/app/auth/_components/text-link";
import { SecondStepForm } from "@/app/auth/second-step/_components/second-step-form";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { SIGN_IN_PATH } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: SECOND_STEP_COPY[await getLocale()].challenge.metaTitle, robots: { index: false } };
}

/** After a right password, for people with the second step on (MED-44). */
export default async function SecondStepPage() {
  const locale = await getLocale();
  const copy = SECOND_STEP_COPY[locale].challenge;
  return (
    <AuthShell locale={locale} title={copy.title} intro={copy.intro} footer={<TextLink href={SIGN_IN_PATH}>{copy.startOver}</TextLink>}>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <SecondStepForm action={secondStepAction} />
    </AuthShell>
  );
}
