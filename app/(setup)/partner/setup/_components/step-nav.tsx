import Link from "next/link";
import { leaveSetupStepAction } from "@/app/(setup)/partner/setup/actions";
import { StepButton } from "@/app/(setup)/partner/setup/_components/step-button";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import type { Locale } from "@/lib/i18n/locales";
import { stepBeside, type PartnerOffer, type SetupStep } from "@/lib/organizations/setup-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { partnerSetupPath } from "@/lib/routes";

type StepNavProps = {
  step: SetupStep;
  offers: PartnerOffer | null;
  isDone: boolean;
  /** False when the step has its own button to go on with. */
  hasButton?: boolean;
  locale: Locale;
};

/** The way to the steps on either side: going on from one that's done, or skipping one that isn't. */
export function StepNav({ step, offers, isDone, hasButton = true, locale }: StepNavProps) {
  const copy = PARTNER_SETUP_COPY[locale];
  const before = stepBeside(step, offers, -1);
  const isLast = stepBeside(step, offers, 1) === null;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-rule pt-6">
      {before ? (
        <Link href={partnerSetupPath(before)} className={`${TEXT_LINK} inline-flex min-h-11 items-center`}>
          {copy.back}
        </Link>
      ) : null}
      {hasButton ? <StepButton action={leaveSetupStepAction.bind(null, step)} label={isDone ? (isLast ? copy.finish : copy.next) : isLast ? copy.first.none : copy.skip} look={isDone ? "primary" : "quiet"} /> : null}
    </div>
  );
}
