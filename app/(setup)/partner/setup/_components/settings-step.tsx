import Link from "next/link";
import { actionClassName } from "@/components/ui/action-styles";
import type { Locale } from "@/lib/i18n/locales";
import type { PartnerOffer } from "@/lib/organizations/setup-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

type SettingsStepProps = {
  offers: PartnerOffer | null;
  isDone: boolean;
  locale: Locale;
};

function placesToDoIt(offers: PartnerOffer | null, locale: Locale): { href: string; label: string }[] {
  const copy = PARTNER_SETUP_COPY[locale].steps;
  return [
    ...(offers === "events" ? [] : [{ href: PARTNER_ROUTES.newBooking, label: copy.first.bookPitch }]),
    ...(offers === "pitches" ? [] : [{ href: PARTNER_ROUTES.newEvent, label: copy.first.addEvent }]),
  ];
}

/** The first booking or event, made on another page of the workspace: the way there (MED-80 brings the way back). */
export function SettingsStep({ offers, isDone, locale }: SettingsStepProps) {
  const copy = PARTNER_SETUP_COPY[locale];
  return (
    <div className="grid gap-8">
      {isDone ? <p className="text-lg font-medium">{copy.done}</p> : null}
      <div className="flex flex-wrap gap-3">
        {placesToDoIt(offers, locale).map(({ href, label }) => (
          <Link key={label} href={href} className={actionClassName(isDone ? "quiet" : "primary")}>
            {label}
          </Link>
        ))}
      </div>
    </div>
  );
}
