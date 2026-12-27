import { INVITE_STEPS_COPY, type InviteStep } from "@/lib/invite-steps-copy";
import type { Locale } from "@/lib/i18n/locales";

const STEPS = ["account", "email", "join"] as const satisfies readonly InviteStep[];

/** Where someone invited to a partner is on the way in (MED-85): the same three steps on the invite, sign-up and code screens. */
export function InviteSteps({ current, locale }: { current: InviteStep; locale: Locale }) {
  const copy = INVITE_STEPS_COPY[locale];
  const now = STEPS.indexOf(current);
  return (
    <ol aria-label={copy.label} className="grid max-w-md grid-cols-3 gap-2">
      {STEPS.map((step, index) => (
        <li
          key={step}
          aria-current={step === current ? "step" : undefined}
          className={`border-t-4 pt-2 text-sm leading-snug ${index <= now ? "border-pitch" : "border-rule"} ${step === current ? "font-semibold" : "text-muted"}`}
        >
          <span className="tabular-nums">{index + 1}. </span>
          {copy.steps[step]}
          {index < now ? <span className="sr-only"> ({copy.done})</span> : null}
        </li>
      ))}
    </ol>
  );
}
