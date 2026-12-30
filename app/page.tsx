import { Suspense } from "react";
import { HostSection } from "@/app/_components/host-section";
import { HowItWorksSection } from "@/app/_components/how-it-works-section";
import { KindsSection } from "@/app/_components/kinds-section";
import { ScheduleSection } from "@/app/_components/schedule-section";
import { SiteFooter } from "@/app/_components/site-footer";
import { SiteOpening } from "@/app/_components/site-opening";
import { RedirectIfSignedIn } from "@/app/auth/_components/redirect-if-signed-in";
import { sortByStart } from "@/lib/events/rules";
import { SAMPLE_EVENTS } from "@/lib/sample-events";

export default function Home() {
  return (
    <>
      {/* The landing page stays static; only this check runs per request. */}
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <SiteOpening />
      <main className="grid gap-12 md:gap-24">
        <ScheduleSection events={sortByStart(SAMPLE_EVENTS)} />
        <KindsSection />
        <HowItWorksSection />
        <HostSection />
      </main>
      <SiteFooter locale="en" />
    </>
  );
}
