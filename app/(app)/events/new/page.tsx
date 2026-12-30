import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createEventAction } from "@/app/(app)/events/new/actions";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { getGroupForMember } from "@/lib/groups/queries";
import { getLocale } from "@/lib/i18n/server";
import { sendPartnersToWorkspace } from "@/lib/organizations/workspace";
import { requirePublicSide } from "@/lib/public-side";
import { PARTNER_ROUTES } from "@/lib/routes";
import { mapTiles } from "@/lib/maps/tiles";
import { addisAbabaDate } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  return { title: EVENT_FORM_COPY[await getLocale()].metaTitle };
}

/**
 * Checks the session (it can expire after proxy.ts ran, and nobody should fill the form only to
 * lose it at submit), then reads today's date in Addis Ababa for the earliest pickable date.
 */
async function FormWithToday({ searchParams }: { searchParams: PageProps<"/events/new">["searchParams"] }) {
  const [params, user, locale] = await Promise.all([searchParams, getSignedInUser(), getLocale()]);
  if (!user) redirect(SIGN_IN_PATH);
  await sendPartnersToWorkspace(PARTNER_ROUTES.newEvent);
  await requirePublicSide();
  // From a group's "Schedule an event" (issue #34): only its organizers get the group's fields.
  const groupId = typeof params.group === "string" ? params.group : "";
  const group = groupId ? await findGroup({ groupId, userId: user.id }) : null;
  return (
    <>
      {group ? <p className="text-lg font-medium">{EVENT_FORM_COPY[locale].group.intro(group.name)}</p> : null}
      <NewEventForm
        isDocked
        action={createEventAction}
        tiles={mapTiles()}
        minDate={addisAbabaDate(new Date())}
        group={group?.role === "organizer" ? { id: group.id, name: group.name } : undefined}
      />
    </>
  );
}

const findGroup = withErrorReporting(
  ({ groupId, userId }: { groupId: string; userId: string }) => ({ operation: "events.new_group", userId, details: { groupId } }),
  ({ groupId, userId }: { groupId: string; userId: string }) => getGroupForMember(getDb(), { groupId, userId }),
);

/** "Host an event" (issue #26). proxy.ts sends signed-out visitors to sign in first. */
export default async function NewEventPage({ searchParams }: PageProps<"/events/new">) {
  const copy = EVENT_FORM_COPY[await getLocale()];
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-8 px-4 py-5 md:px-8 md:py-10">
      <div className="grid gap-2">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="max-w-prose text-lg text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<span className="h-96 animate-pulse rounded-lg bg-rule/60 motion-reduce:animate-none" />}>
        <FormWithToday searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
