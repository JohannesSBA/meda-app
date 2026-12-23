import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { TextLink } from "@/app/auth/_components/text-link";
import { SecondStepSettings } from "@/app/auth/second-step/set-up/_components/second-step-settings";
import { loadSecondStep } from "@/lib/auth/second-step";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { getSignedInUser, SECOND_STEP_SETUP_PATH, SIGN_IN_PATH } from "@/lib/auth/server";
import { signInPathFor } from "@/lib/auth/return-path";
import { getLocale } from "@/lib/i18n/server";
import { ADMIN_ROUTES, PARTNER_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: SECOND_STEP_COPY[await getLocale()].setUp.metaTitle, robots: { index: false } };
}

/** Turns the second step on, renews its backup codes, or turns it off (MED-44). */
export default async function SetUpSecondStepPage() {
  const [locale, user] = await Promise.all([getLocale(), getSignedInUser()]);
  if (!user) redirect(signInPathFor(SIGN_IN_PATH, SECOND_STEP_SETUP_PATH));
  const { isOn, use } = await loadSecondStep(user.id);
  // Nothing here for anyone else, unless it is still on from when they had it.
  if (use === "not-offered" && !isOn) redirect(SIGNED_IN_ROUTES.settings);
  const copy = SECOND_STEP_COPY[locale].setUp;
  const settings = use === "offered" ? PARTNER_ROUTES.settings : SIGNED_IN_ROUTES.settings;
  return (
    <AuthShell
      locale={locale}
      title={copy.title}
      intro={isOn ? undefined : use === "required" ? `${copy.intro} ${copy.adminIntro}` : copy.intro}
      footer={<TextLink href={settings}>{copy.back}</TextLink>}
    >
      <SecondStepSettings isOn={isOn} canTurnOff={use !== "required"} doneHref={use === "required" ? ADMIN_ROUTES.home : settings} />
    </AuthShell>
  );
}
