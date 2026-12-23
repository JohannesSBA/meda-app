"use client";

import { LABEL } from "@/app/auth/_components/field-styles";
import { useLocale } from "@/lib/i18n/locale-context";
import { SERIES_COPY } from "@/lib/series-copy";
import { SERIES_SCOPES, type SeriesScope } from "@/lib/series/rules";

/** Whether a change is for one date of a series, or for the later ones too (MED-54). */
export function ScopeChoice({ id, legend, hints, chosen, onChoose }: { /** Two of these share a screen. */ id: string; legend: string; hints: Record<SeriesScope, string>; chosen: SeriesScope; onChoose: (scope: SeriesScope) => void }) {
  const { scope: words } = SERIES_COPY[useLocale()].change;
  return (
    <fieldset className="grid gap-1">
      <legend className={LABEL}>{legend}</legend>
      {SERIES_SCOPES.map((option) => (
        <label key={option} className="flex items-start gap-3 py-2 text-base">
          <input
            // React resets the form after an action, which picks each radio's default: keep that at the choice made.
            ref={(radio) => {
              if (radio) radio.defaultChecked = option === chosen;
            }}
            type="radio"
            name="scope"
            value={option}
            checked={option === chosen}
            onChange={() => onChoose(option)}
            aria-describedby={`${id}-scope-${option}-hint`}
            className="mt-1 size-5 shrink-0 accent-clay"
          />
          <span className="grid gap-0.5">
            <span className="font-medium">{words[option]}</span>
            <span id={`${id}-scope-${option}-hint`} className="text-sm text-muted">
              {hints[option]}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
