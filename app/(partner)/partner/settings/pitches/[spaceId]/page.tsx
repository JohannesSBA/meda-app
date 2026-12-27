import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Section } from "@/app/(app)/settings/_components/settings-sections";
import { LoadingRows } from "@/app/(partner)/partner/_components/screen";
import { TeamButton } from "@/app/(partner)/partner/settings/_components/team-button";
import { ClosureForm } from "@/app/(partner)/partner/settings/pitches/[spaceId]/_components/closure-form";
import { SetupForm } from "@/app/(partner)/partner/settings/pitches/[spaceId]/_components/setup-form";
import { removeClosureAction } from "@/app/(partner)/partner/settings/setup-actions";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import type { SpaceClosureRow } from "@/lib/db/schema";
import { santimToEtb } from "@/lib/events/new-event";
import { formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { typedHours } from "@/lib/organizations/space-setup-rules";
import { loadSpaceDetails, requireWorkspace } from "@/lib/organizations/workspace";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { venueSettingTitle } from "@/lib/partner-settings-copy";
import { partnerSettingPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

type Props = PageProps<"/partner/settings/pitches/[spaceId]">;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(SPACE_SETUP_COPY[locale].open), robots: { index: false } };
}

function ClosureList({ spaceId, closures, locale }: { spaceId: string; closures: SpaceClosureRow[]; locale: Locale }) {
  const copy = SPACE_SETUP_COPY[locale].closures;
  if (closures.length === 0) return <p className="text-base">{copy.none}</p>;
  const moment = (at: Date) => `${formatShortDate(at.toISOString(), locale)}, ${formatTime(at.toISOString(), locale)}`;
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {closures.map(({ id, reason, startsAt, endsAt }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="text-lg font-medium break-words">{reason}</p>
            <p className="text-base text-muted tabular-nums">{copy.until(moment(startsAt), moment(endsAt))}</p>
          </div>
          <TeamButton action={removeClosureAction.bind(null, spaceId, id)} label={copy.remove} name={copy.removeFor(reason, moment(startsAt))} />
        </li>
      ))}
    </ul>
  );
}

/** Only the owner sets a pitch up; staff get a 404, like someone from another partner. */
async function PitchSetup({ params }: Pick<Props, "params">) {
  const [{ spaceId }, workspace, locale] = await Promise.all([params, requireWorkspace("manageVenue"), getLocale()]);
  const now = new Date();
  const details = await loadSpaceDetails({ organizationId: workspace.organizationId, spaceId, now });
  if (!details) notFound();
  const { space, hours, closures } = details;
  const copy = SPACE_SETUP_COPY[locale];
  return (
    <>
      <h1 className="font-title text-4xl break-words md:text-5xl">{space.name}</h1>
      <div className="grid gap-10">
        <Section id="pitch-setup-title" title={copy.setup.title}>
          <SetupForm spaceId={spaceId} saved={{ rate: space.hourlyRateSantim === null ? "" : santimToEtb(space.hourlyRateSantim), hours: typedHours(hours) }} />
        </Section>
        <Section id="pitch-closures-title" title={copy.closures.title}>
          <p className="text-base text-muted">{copy.closures.intro}</p>
          <ClosureList spaceId={spaceId} closures={closures} locale={locale} />
          <ClosureForm spaceId={spaceId} minDate={addisAbabaDate(now)} />
        </Section>
      </div>
    </>
  );
}

/** One pitch: its price for an hour, when it's open, and when it's closed (MED-60). */
export default async function PitchSetupPage({ params }: Props) {
  const locale = await getLocale();
  return (
    <main className="grid w-full flex-1 content-start gap-6 px-4 py-8 md:gap-8 md:px-0 md:py-12">
      <Link href={partnerSettingPath("pitches")} className={`${TEXT_LINK} min-h-11 content-center justify-self-start`}>
        {venueSettingTitle("pitches", locale)}
      </Link>
      <Suspense fallback={<LoadingRows label={PARTNER_WORKSPACE_COPY[locale].loading} />}>
        <PitchSetup params={params} />
      </Suspense>
    </main>
  );
}
