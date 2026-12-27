import Link from "next/link";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";
import type { OrganizationSpaceRow } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/locales";
import { REPORT_PRESETS, reportHref, type ReportFilter } from "@/lib/partner-reports/filter";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { PARTNER_ROUTES } from "@/lib/routes";

const FIELD_LABEL = `grid min-w-0 content-start gap-2 ${LABEL}`;
const INPUT = `${FIELD} min-w-0 font-normal`;

/** Which days and pitch the whole report is about. Links and a plain GET form, so the address can be kept. */
export function ReportFilters({ filter, spaces, locale }: { filter: ReportFilter; spaces: readonly OrganizationSpaceRow[]; locale: Locale }) {
  const copy = PARTNER_REPORTS_COPY[locale].filter;
  const pitch = PARTNER_SPACES_COPY[locale].filter;
  return (
    <div className="grid gap-1">
      <nav aria-label={copy.presets} className="-mx-1 flex flex-wrap gap-x-1">
        {REPORT_PRESETS.map((preset) => (
          <Link
            key={preset}
            href={reportHref(PARTNER_ROUTES.reports, { ...filter, preset })}
            aria-current={preset === filter.preset ? "true" : undefined}
            className={`flex min-h-11 items-center rounded-lg px-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${preset === filter.preset ? "bg-clay/10 text-clay" : "text-muted hover:bg-ink/6 hover:text-ink"}`}
          >
            {copy.preset[preset]}
          </Link>
        ))}
      </nav>
      <details open={filter.preset === null || filter.spaceId !== null}>
        <summary className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">{copy.more}</summary>
        <form action={PARTNER_ROUTES.reports} className="grid gap-4 py-3">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <label className={FIELD_LABEL}>
              {copy.from}
              <input type="date" name="from" defaultValue={filter.from} required aria-describedby="report-days-hint" className={INPUT} />
            </label>
            <label className={FIELD_LABEL}>
              {copy.to}
              <input type="date" name="to" defaultValue={filter.to} required aria-describedby="report-days-hint" className={INPUT} />
            </label>
            {spaces.length > 0 ? (
              <label className={`${FIELD_LABEL} col-span-2 lg:col-span-1`}>
                {pitch.label}
                <select name="pitch" defaultValue={filter.spaceId ?? ""} className={INPUT}>
                  <option value="">{pitch.any}</option>
                  {spaces.map(({ id, name, retiredAt }) => (
                    <option key={id} value={id}>
                      {retiredAt ? pitch.retired(name) : name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          <p id="report-days-hint" className="text-sm text-muted">
            {copy.hint}
          </p>
          <ActionButton type="submit" variant="quiet" className="justify-self-start">
            {copy.submit}
          </ActionButton>
        </form>
      </details>
    </div>
  );
}
