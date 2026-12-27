"use client";

import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { FieldError, fieldErrorProps } from "@/components/ui/field-error";
import { weekdayName } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { WEEKDAYS, type SetupErrors, type TypedHours, type Weekday } from "@/lib/organizations/space-setup-rules";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";

/** What an hour on the pitch costs. */
export function RateField({ value, onChange, error }: { value: string; onChange: (rate: string) => void; error: string | null }) {
  const copy = SPACE_SETUP_COPY[useLocale()].setup;
  return (
    <div className="grid gap-2">
      <label htmlFor="rate" className={LABEL}>
        {copy.rate.label}
      </label>
      <input id="rate" name="rate" type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} {...fieldErrorProps("rate", error, "rate-hint")} className={`${FIELD} tabular-nums sm:max-w-60`} />
      <p id="rate-hint" className="max-w-prose text-sm text-muted">
        {copy.rate.hint}
      </p>
      <FieldError of="rate" message={error} />
    </div>
  );
}

/** When the pitch opens and closes on each day of the week. The form holds the times, so a refused submit keeps them as typed. */
export function WeekHours({ hours, onChange, problems }: { hours: TypedHours; onChange: (hours: TypedHours) => void; problems?: SetupErrors["hours"] }) {
  const locale = useLocale();
  const { setup: copy, errors: say } = SPACE_SETUP_COPY[locale];
  const change = (weekday: Weekday, times: Partial<TypedHours[Weekday]>) => onChange({ ...hours, [weekday]: { ...hours[weekday], ...times } });
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {WEEKDAYS.map((weekday) => {
        const day = weekdayName(weekday, locale);
        const problem = problems?.[weekday];
        return (
          <li key={weekday} className="grid gap-2 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
            <p className="text-base font-medium">{day}</p>
            <div className="grid grid-cols-2 gap-3">
              {(["opens", "closes"] as const).map((which) => (
                <label key={which} className="grid gap-1 text-sm text-muted">
                  {copy[which]}
                  <input
                    name={`${which}-${weekday}`}
                    type="time"
                    step={900}
                    value={hours[weekday][which]}
                    onChange={(event) => change(weekday, { [which]: event.target.value })}
                    aria-label={copy.dayTime(day, copy[which])}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? `hours-${weekday}-error` : undefined}
                    className={`${FIELD} tabular-nums`}
                  />
                </label>
              ))}
            </div>
            {problem ? (
              <p id={`hours-${weekday}-error`} className={"text-sm font-medium text-clay sm:col-start-2"}>
                {say[problem]}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
