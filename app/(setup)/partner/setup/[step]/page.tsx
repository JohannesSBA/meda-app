import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OffersForm } from "@/app/(setup)/partner/setup/_components/offers-form";
import { SettingsStep } from "@/app/(setup)/partner/setup/_components/settings-step";
import { StepFrame } from "@/app/(setup)/partner/setup/_components/step-frame";
import { getLocale } from "@/lib/i18n/server";
import { isSetupStep, stepBeside, stepsFor } from "@/lib/organizations/setup-rules";
import { requireSetup } from "@/lib/organizations/setup-service";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_ROUTES, partnerSetupPath } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: PARTNER_SETUP_COPY[await getLocale()].metaTitle, robots: { index: false } };
}

/** One step of setting up a new partner (MED-76). */
export default async function SetupStepPage({ params }: PageProps<"/partner/setup/[step]">) {
  const [{ step }, { workspace, setup }, locale] = await Promise.all([params, requireSetup(), getLocale()]);
  if (!isSetupStep(step)) notFound();
  const { offers } = setup;
  const steps = stepsFor(offers);
  // An old link to a step that doesn't fit what they do.
  if (!steps.includes(step)) redirect(PARTNER_ROUTES.setup);
  const copy = PARTNER_SETUP_COPY[locale];
  const before = stepBeside(step, offers, -1);
  return (
    <StepFrame number={steps.indexOf(step) + 1} count={steps.length} locale={locale}>
      <div className="grid gap-3">
        <h1 className="font-title text-4xl text-balance break-words md:text-5xl">{step === "welcome" ? copy.welcome.title(workspace.organizationName) : copy.steps[step].title}</h1>
        <p className="max-w-prose text-lg text-muted">{step === "welcome" ? copy.welcome.body : copy.steps[step].body}</p>
      </div>
      {step === "welcome" ? (
        <OffersForm offers={offers} />
      ) : (
        <SettingsStep step={step} offers={offers} isDone={setup.done.includes(step)} isLast={stepBeside(step, offers, 1) === null} backHref={before ? partnerSetupPath(before) : null} locale={locale} />
      )}
    </StepFrame>
  );
}
