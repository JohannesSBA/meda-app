import type { ReactNode } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import type { EventSeriesRow, OrganizationSpaceRow } from "@/lib/db/schema";
import { kindName } from "@/lib/events/categories";
import { MAX_SEARCH_LENGTH } from "@/lib/events/search";
import type { Locale } from "@/lib/i18n/locales";
import { EVENT_STATES, hasChoices, type EventsFilter } from "@/lib/organizations/event-filter";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { PARTNER_ROUTES } from "@/lib/routes";
import { describePattern } from "@/lib/series-copy";

const FIELD_LABEL = `grid min-w-0 content-start gap-2 ${LABEL}`;
const INPUT = `${FIELD} min-w-0 font-normal`;

function Choice({ label, name, value, any, children }: { label: string; name: string; value: string | null; any: string; children: ReactNode }) {
  return (
    <label className={FIELD_LABEL}>
      {label}
      <select name={name} defaultValue={value ?? ""} className={INPUT}>
        <option value="">{any}</option>
        {children}
      </select>
    </label>
  );
}

type EventFiltersProps = { filter: EventsFilter; choices: { kinds: string[]; series: EventSeriesRow[]; spaces: OrganizationSpaceRow[] }; locale: Locale };

/** Narrows the event list. A plain GET form, so it works before JavaScript loads and the address can be shared. */
export function EventFilters({ filter, choices, locale }: EventFiltersProps) {
  const copy = PARTNER_EVENTS_COPY[locale];
  const pitch = PARTNER_SPACES_COPY[locale].filter;
  return (
    <form role="search" action={PARTNER_ROUTES.events} className="grid gap-3">
      {filter.view === "past" ? <input type="hidden" name="view" value="past" /> : null}
      <div className="flex max-w-xl flex-wrap items-end gap-3">
        <label className={`${FIELD_LABEL} flex-1 basis-56`}>
          {copy.search}
          <input type="search" name="q" defaultValue={filter.query} maxLength={MAX_SEARCH_LENGTH} enterKeyHint="search" className={INPUT} />
        </label>
        <ActionButton type="submit" variant="quiet">
          {copy.searchSubmit}
        </ActionButton>
      </div>
      <details open={hasChoices(filter)}>
        <summary className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">{copy.filters}</summary>
        <div className="grid gap-4 py-3">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={FIELD_LABEL}>
              {copy.from}
              <input type="date" name="from" defaultValue={filter.from ?? ""} aria-describedby="dates-hint" className={INPUT} />
            </label>
            <label className={FIELD_LABEL}>
              {copy.to}
              <input type="date" name="to" defaultValue={filter.to ?? ""} aria-describedby="dates-hint" className={INPUT} />
            </label>
            <Choice label={copy.state.label} name="status" value={filter.state} any={copy.state.any}>
              {EVENT_STATES.map((state) => (
                <option key={state} value={state}>
                  {copy.state.options[state]}
                </option>
              ))}
            </Choice>
            <Choice label={copy.kind.label} name="kind" value={filter.kind} any={copy.kind.any}>
              {choices.kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {kindName(kind, locale)}
                </option>
              ))}
            </Choice>
            {choices.series.length > 0 ? (
              <Choice label={copy.series.label} name="series" value={filter.seriesId} any={copy.series.any}>
                {choices.series.map((series) => (
                  <option key={series.id} value={series.id}>
                    {series.title} · {describePattern(series, locale)}
                  </option>
                ))}
              </Choice>
            ) : null}
            {choices.spaces.length > 0 ? (
              <Choice label={pitch.label} name="pitch" value={filter.spaceId} any={pitch.any}>
                {choices.spaces.map(({ id, name, retiredAt }) => (
                  <option key={id} value={id}>
                    {retiredAt ? pitch.retired(name) : name}
                  </option>
                ))}
              </Choice>
            ) : null}
          </div>
          <p id="dates-hint" className="text-sm text-muted">
            {copy.datesHint}
          </p>
          <ActionButton type="submit" variant="quiet" className="justify-self-start">
            {copy.apply}
          </ActionButton>
        </div>
      </details>
    </form>
  );
}
