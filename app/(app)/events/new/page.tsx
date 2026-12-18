import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createEventAction } from "@/app/(app)/events/new/actions";
import { NewEventForm } from "@/app/(app)/events/new/_components/new-event-form";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { EVENT_FORM_COPY as copy } from "@/lib/event-form-copy";
import { addisAbabaDate } from "@/lib/time";

export const metadata: Metadata = { title: copy.metaTitle };

/**
 * Checks the session (it can expire after proxy.ts ran, and nobody should fill the form only to
 * lose it at submit), then reads today's date in Addis Ababa for the earliest pickable date.
 */
async function FormWithToday() {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return <NewEventForm action={createEventAction} minDate={addisAbabaDate(new Date())} />;
}

/** "Host an event" (issue #26). proxy.ts sends signed-out visitors to sign in first. */
export default function NewEventPage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl flex-1 content-start gap-8 px-4 py-8 md:px-8 md:py-12">
      <div className="grid gap-2">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="max-w-prose text-lg text-muted">{copy.intro}</p>
      </div>
      <Suspense fallback={<span className="h-96 animate-pulse rounded-lg bg-rule/60 motion-reduce:animate-none" />}>
        <FormWithToday />
      </Suspense>
    </main>
  );
}
