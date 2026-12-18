import { EventDetail } from "@/app/_components/event-detail";
import { HostSection } from "@/app/_components/host-section";
import { KindsSection } from "@/app/_components/kinds-section";
import { PaymentsSection } from "@/app/_components/payments-section";
import { ReserveSection } from "@/app/_components/reserve-section";
import { RolesSection } from "@/app/_components/roles-section";
import { ScheduleSection } from "@/app/_components/schedule-section";
import { SiteFooter } from "@/app/_components/site-footer";
import { SiteOpening } from "@/app/_components/site-opening";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { Suspense } from "react";
import { getLandingEvents } from "@/lib/landing-events";

export default function Home() {
  const { next, later, days, featured } = getLandingEvents();

  return (
    <>
      {/* The landing page stays static; only this check runs per request. */}
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <SiteOpening next={next} later={later} />
      <main className="flex flex-col gap-[clamp(5rem,10vw,12rem)] pb-[clamp(5rem,10vw,12rem)]">
        <KindsSection />
        <ScheduleSection days={days} />
        <EventDetail event={featured} />
        <RolesSection />
        <PaymentsSection />
        <ReserveSection event={featured} />
        <HostSection />
      </main>
      <SiteFooter locale="en" />
    </>
  );
}
