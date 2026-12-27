import type { Metadata } from "next";
import Link from "next/link";
import { BookPitchForm } from "@/app/(partner)/partner/bookings/_components/book-pitch-form";
import { bookPitchAction } from "@/app/(partner)/partner/bookings/pitch-actions";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { RENTAL_LIMITS } from "@/lib/bookings/rental-form";
import { getLocale } from "@/lib/i18n/server";
import { parseDay } from "@/lib/organizations/calendar";
import { parsePitch } from "@/lib/organizations/event-filter";
import { timeToMinutes } from "@/lib/organizations/space-setup-rules";
import { may } from "@/lib/organizations/rules";
import { loadBookingChoices, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";
import { partnerSettingPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

type Props = PageProps<"/partner/bookings/new">;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(PITCH_BOOKING_COPY[locale].form.title), robots: { index: false } };
}

/** `?pitch=`, `?day=`, `?time=` and `?minutes=` fill the form in, from a free hour in the calendar. */
async function BookPitch({ searchParams }: Pick<Props, "searchParams">) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("takeBookings"), getLocale()]);
  const copy = PITCH_BOOKING_COPY[locale];
  if (workspace.pausedAt) return <p className="text-lg">{copy.refusals.paused}</p>;
  const { spaces, hasPlace } = await loadBookingChoices(workspace.organizationId);
  if (spaces.length === 0 || !hasPlace) {
    return (
      <div className="grid max-w-prose gap-2 text-lg">
        <p>{spaces.length === 0 ? copy.setup.noPitches : copy.setup.noPlace}</p>
        {may(workspace, "manageVenue") ? (
          <Link href={partnerSettingPath(spaces.length === 0 ? "pitches" : "place")} className={`${TEXT_LINK} justify-self-start`}>
            {copy.setup.open}
          </Link>
        ) : (
          <p>{copy.setup.askOwner}</p>
        )}
      </div>
    );
  }
  const asked = parsePitch(params);
  const pitch = spaces.find(({ id }) => id === asked) ?? (spaces.length === 1 ? spaces[0] : null);
  const time = typeof params.time === "string" && timeToMinutes(params.time) !== null ? params.time : "";
  const minutes = RENTAL_LIMITS.minutes.includes(Number(params.minutes)) ? Number(params.minutes) : 60;
  return (
    <BookPitchForm
      action={bookPitchAction}
      spaces={spaces.map(({ id, name, hourlyRateSantim }) => ({ id, name, hourlyRateSantim }))}
      start={{ spaceId: pitch?.id ?? "", date: parseDay(params.day) ?? addisAbabaDate(new Date()), time, minutes: String(minutes) }}
    />
  );
}

/** Books a whole pitch for one guest (MED-61). */
export default async function BookPitchPage({ searchParams }: Props) {
  const locale = await getLocale();
  const copy = PITCH_BOOKING_COPY[locale].form;
  return (
    <Screen title={copy.title} intro={copy.intro} loading={PARTNER_WORKSPACE_COPY[locale].loading}>
      <BookPitch searchParams={searchParams} />
    </Screen>
  );
}
