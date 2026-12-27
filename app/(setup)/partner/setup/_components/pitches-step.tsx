import Link from "next/link";
import type { ReactNode } from "react";
import { PitchForm } from "@/app/(setup)/partner/setup/_components/pitch-form";
import { PitchLikeForm } from "@/app/(setup)/partner/setup/_components/pitch-like-form";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import type { OrganizationSpaceRow } from "@/lib/db/schema";
import { santimToEtb } from "@/lib/events/new-event";
import { formatEtb, formatTime, weekdayName } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { everyDay, hoursRuns, typedHours, type DayHours, type Weekday } from "@/lib/organizations/space-setup-rules";
import { PARTNER_SETUP_COPY } from "@/lib/partner-setup-copy";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { NEW_PITCH, partnerSetupPitchPath } from "@/lib/routes";

export type PitchWithHours = { space: OrganizationSpaceRow; hours: DayHours[] };

/** What a new pitch's form starts from. They change it when it's wrong, which is quicker than filling it in. */
const USUAL_DAY = { opens: "08:00", closes: "22:00" } as const;

/** "8:00 AM to 10:00 PM every day", or a line for each stretch of days. */
export function hoursLines(hours: readonly DayHours[], locale: Locale): string[] {
  const copy = PARTNER_SETUP_COPY[locale].pitches;
  const time = (minutes: number) => formatTime(new Date(Date.UTC(2024, 0, 1, 0, minutes)).toISOString(), locale, "UTC");
  const day = (weekday: Weekday) => weekdayName(weekday, locale, "short");
  const runs = hoursRuns(hours);
  if (runs.length === 0) return [copy.noHours];
  return runs.map(({ from, to, opensMinute, closesMinute }) => {
    const times = copy.times(time(opensMinute), time(closesMinute));
    if (from === 1 && to === 7) return copy.allDays(times);
    return copy.on(from === to ? day(from) : copy.days(day(from), day(to)), times);
  });
}

/** Adding pitches (MED-77): the first with its price and hours, the next ones by name. `editing` is a pitch's id, or `NEW_PITCH`. */
export function PitchesStep({ pitches, editing, nav, locale }: { pitches: PitchWithHours[]; editing: string | undefined; /** The way to the other steps, left out while a listed pitch is changed or a different one added. */ nav: ReactNode; locale: Locale }) {
  const copy = PARTNER_SETUP_COPY[locale].pitches;
  const chosen = pitches.find(({ space }) => space.id === editing);
  if (chosen) {
    const { space, hours } = chosen;
    const rate = space.hourlyRateSantim === null ? "" : santimToEtb(space.hourlyRateSantim);
    return <PitchForm key={space.id} spaceId={space.id} start={{ name: space.name, rate, hours: typedHours(hours) }} canCancel />;
  }
  const isFirst = pitches.length === 0;
  if (isFirst || editing === NEW_PITCH) {
    return (
      <>
        <PitchForm key={NEW_PITCH} spaceId={null} start={{ name: "", rate: "", hours: everyDay(USUAL_DAY) }} canCancel={!isFirst} />
        {isFirst ? nav : null}
      </>
    );
  }
  const latest = pitches.reduce((last, pitch) => (pitch.space.createdAt > last.space.createdAt ? pitch : last)).space;
  return (
    <div className="grid gap-8">
      <section aria-labelledby="setup-pitches" className="grid gap-2">
        <h2 id="setup-pitches" className="text-xl font-semibold">
          {copy.added}
        </h2>
        <ul className="divide-y divide-rule border-y border-rule">
          {pitches.map(({ space, hours }) => (
            <li key={space.id} className="flex items-start justify-between gap-4 py-3">
              <div className="min-w-0 text-base text-muted tabular-nums">
                <p className="text-lg font-medium break-words text-ink">{space.name}</p>
                <p>{space.hourlyRateSantim === null ? SPACE_SETUP_COPY[locale].noRate : SPACE_SETUP_COPY[locale].perHour(formatEtb(space.hourlyRateSantim, locale))}</p>
                {hoursLines(hours, locale).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
              <Link href={partnerSetupPitchPath(space.id)} aria-label={copy.editName(space.name)} className={`${TEXT_LINK} inline-flex min-h-11 shrink-0 items-center`}>
                {copy.edit}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="setup-pitch-like" className="grid gap-4">
        <div className="grid gap-1">
          <h2 id="setup-pitch-like" className="text-xl font-semibold break-words">
            {copy.like.title(latest.name)}
          </h2>
          <p className="text-base text-muted">{copy.like.body}</p>
        </div>
        <PitchLikeForm spaceId={latest.id} />
        <Link href={partnerSetupPitchPath(NEW_PITCH)} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start`}>
          {copy.different}
        </Link>
      </section>
      {nav}
    </div>
  );
}
