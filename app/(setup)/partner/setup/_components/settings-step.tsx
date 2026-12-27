import Link from "next/link";
import { leaveSetupStepAction } from "@/app/(setup)/partner/setup/actions";
import { StepButton } from "@/app/(setup)/partner/setup/_components/step-button";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import type { Locale } from "@/lib/i18n/locales";
import type { PartnerOffer, SetupStep } from "@/lib/organizations/setup-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

type SettingsStepProps = {
  step: Exclude<SetupStep, "welcome">;
  offers: PartnerOffer | null;
  isDone: boolean;
  isLast: boolean;
  backHref: string | null;
  locale: Locale;
};

/** Where the step's form is today. Each step gets its own form in the wizard instead (MED-77 to MED-80). */
function placesToDoIt(step: SettingsStepProps["step"], offers: PartnerOffer | null, locale: Locale): { href: string; label: string }[] {
  const copy = PARTNER_SETUP_COPY[locale].steps;
  if (step !== "first") return [{ href: PARTNER_ROUTES.settings, label: copy[step].open }];
  return [
    ...(offers === "events" ? [] : [{ href: PARTNER_ROUTES.newBooking, label: copy.first.bookPitch }]),
    ...(offers === "pitches" ? [] : [{ href: PARTNER_ROUTES.newEvent, label: copy.first.addEvent }]),
  ];
}

/** A step done on another page of the workspace: the way there, and the way on. */
export function SettingsStep({ step, offers, isDone, isLast, backHref, locale }: SettingsStepProps) {
  const copy = PARTNER_SETUP_COPY[locale];
  return (
    <div className="grid gap-8">
      {isDone ? <p className="text-lg font-medium">{copy.done}</p> : null}
      <div className="flex flex-wrap gap-3">
        {placesToDoIt(step, offers, locale).map(({ href, label }) => (
          <Link key={label} href={href} className={actionClassName(isDone ? "quiet" : "primary")}>
            {label}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule pt-6">
        {backHref ? (
          <Link href={backHref} className={`${TEXT_LINK} inline-flex min-h-11 items-center`}>
            {copy.back}
          </Link>
        ) : null}
        <StepButton action={leaveSetupStepAction.bind(null, step)} label={isDone ? (isLast ? copy.finish : copy.next) : copy.skip} look={isDone ? "primary" : "quiet"} />
      </div>
    </div>
  );
}
