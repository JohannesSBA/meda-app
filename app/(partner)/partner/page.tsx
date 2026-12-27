import type { Metadata } from "next";
import { Calendar } from "@/app/(partner)/partner/_components/calendar";
import { AskSecondStep } from "@/app/(partner)/partner/_components/ask-second-step";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { SetupDone } from "@/app/(partner)/partner/_components/setup-done";
import { getLocale } from "@/lib/i18n/server";
import { sendOwnerToSetup } from "@/lib/organizations/setup-service";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.calendar.title), robots: { index: false } };
}

/** The workspace's first page: this month's events. An owner still setting up goes to the next step, unless they asked for a certain day, month or pitch. */
export default async function PartnerCalendarPage({ searchParams }: PageProps<"/partner">) {
  const params = await searchParams;
  if (Object.keys(params).length === 0) await sendOwnerToSetup();
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.calendar.title} loading={copy.loading}>
      {params.setup === "done" ? <SetupDone /> : null}
      <AskSecondStep />
      <Calendar searchParams={searchParams} />
    </Screen>
  );
}
