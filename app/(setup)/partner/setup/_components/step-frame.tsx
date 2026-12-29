import type { ReactNode } from "react";
import { putOffSetupAction } from "@/app/(setup)/partner/setup/actions";
import { StepButton } from "@/app/(setup)/partner/setup/_components/step-button";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";

/** Every step's screen: how far along it is, the way out, and the one thing to do. */
export function StepFrame({ number, count, locale, children }: { number: number; count: number; locale: Locale; children: ReactNode }) {
  const copy = PARTNER_SETUP_COPY[locale];
  return (
    <main className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-8 px-4 py-6 md:px-8 md:py-12">
      <div className="grid gap-2">
        <div className="flex min-h-11 items-center justify-between gap-4">
          <p className="text-base font-semibold tabular-nums">{copy.progress(number, count)}</p>
          <StepButton action={putOffSetupAction} label={copy.later} look="text" />
        </div>
        <div aria-hidden="true" className="flex gap-1.5">
          {Array.from({ length: count }, (_, index) => (
            <span key={index} className={`h-1.5 flex-1 rounded-full ${index < number ? "bg-chart" : "bg-rule"}`} />
          ))}
        </div>
      </div>
      {children}
    </main>
  );
}
