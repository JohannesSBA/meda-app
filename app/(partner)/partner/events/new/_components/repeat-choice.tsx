"use client";

import { useState, type ReactNode } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { weekdayName } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { SERIES_COPY } from "@/lib/series-copy";
import { ENDINGS, REPEAT_CHOICES, type RepeatField, type RepeatState, type RepeatValues } from "@/lib/series/form";
import { MONTH_WEEKS, SERIES_LIMITS, SERIES_REPEATS, WEEKDAYS } from "@/lib/series/rules";

function Choice({ id, label, options, initial, onChange, describedBy }: { id: string; label: string; options: (readonly [value: string | number, words: string])[]; initial?: string | number; onChange?: (value: string) => void; describedBy?: string }) {
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <select id={id} name={id} defaultValue={initial} onChange={onChange && ((event) => onChange(event.target.value))} aria-describedby={describedBy} className={FIELD}>
        {options.map(([value, words]) => (
          <option key={value} value={value}>
            {words}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * How a partner's new event, or the later dates of a series, repeats (MED-53). Keyed by what was last sent where it's used, so React's
 * form reset after a refused submit lands on those choices.
 */
export function RepeatChoice({ state, initial }: { state?: RepeatState; /** How a series repeats now, when changing its later dates (MED-54). It can't stop repeating there. */ initial?: RepeatValues }) {
  const locale = useLocale();
  const copy = SERIES_COPY[locale].form;
  const sent = state?.values ?? initial;
  const [repeats, setRepeats] = useState<string>(sent?.repeats ?? "no");
  const [ends, setEnds] = useState<string>(sent?.ends ?? "never");
  const errorProps = (field: RepeatField) => (state?.errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {});
  const message = (field: RepeatField): ReactNode =>
    state?.errors[field] ? (
      <p id={`${field}-error`} className="text-sm font-medium text-clay">
        {state.errors[field]}
      </p>
    ) : null;

  return (
    <section className="grid gap-5 md:grid-cols-3">
      <Choice id="repeats" label={copy.repeats.label} options={(initial ? SERIES_REPEATS : REPEAT_CHOICES).map((choice) => [choice, copy.repeats.options[choice]])} initial={sent?.repeats} onChange={setRepeats} describedBy={repeats === "no" ? undefined : "repeats-hint"} />
      {repeats === "weekly" ? (
        <>
          <Choice
            id="intervalWeeks"
            label={copy.intervalWeeks.label}
            options={Array.from({ length: SERIES_LIMITS.intervalMax }, (_, index) => [index + 1, copy.intervalWeeks.option(index + 1)])}
            initial={sent?.intervalWeeks}
          />
          <fieldset className="grid gap-2 md:col-span-3" {...errorProps("weekdays")}>
            <legend className={`${LABEL} mb-2`}>{copy.weekdays}</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => (
                <label
                  key={day}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-rule px-3 text-base has-checked:border-ink has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
                >
                  <input type="checkbox" name="weekdays" value={day} defaultChecked={sent?.weekdays.includes(day)} aria-label={weekdayName(day, locale)} className="size-5 accent-clay focus-visible:outline-none" />
                  <span aria-hidden="true">{weekdayName(day, locale, "short")}</span>
                </label>
              ))}
            </div>
            {message("weekdays")}
          </fieldset>
        </>
      ) : null}
      {repeats === "monthly" ? (
        <>
          <Choice id="monthWeek" label={copy.monthWeek} options={MONTH_WEEKS.map((week) => [week, SERIES_COPY[locale].ordinals[week - 1]])} initial={sent?.monthWeek} />
          <Choice id="monthDay" label={copy.monthDay} options={WEEKDAYS.map((day) => [day, weekdayName(day, locale)])} initial={sent?.monthDay} />
        </>
      ) : null}
      {repeats === "no" ? null : (
        <>
          <Choice id="ends" label={copy.ends.label} options={ENDINGS.map((ending) => [ending, copy.ends.options[ending]])} initial={sent?.ends} onChange={setEnds} />
          {ends === "on" ? (
            <div className="grid content-start gap-2">
              <label htmlFor="endsOn" className={LABEL}>
                {copy.endsOn}
              </label>
              <input id="endsOn" name="endsOn" type="date" defaultValue={sent?.endsOn} className={FIELD} {...errorProps("endsOn")} />
              {message("endsOn")}
            </div>
          ) : null}
          {ends === "after" ? (
            <div className="grid content-start gap-2">
              <label htmlFor="maxDates" className={LABEL}>
                {copy.maxDates}
              </label>
              <input
                id="maxDates"
                name="maxDates"
                type="number"
                inputMode="numeric"
                min={initial ? 1 : SERIES_LIMITS.datesMin}
                max={SERIES_LIMITS.datesMax}
                defaultValue={sent?.maxDates || "10"}
                className={`${FIELD} tabular-nums`}
                {...errorProps("maxDates")}
              />
              {message("maxDates")}
            </div>
          ) : null}
          <p id="repeats-hint" className="max-w-prose text-sm text-muted md:col-span-3">
            {initial ? SERIES_COPY[locale].change.daysHint : copy.hint}
          </p>
        </>
      )}
    </section>
  );
}
