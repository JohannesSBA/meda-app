import { Suspense, type ReactNode } from "react";
import { sendPartnersToWorkspace } from "@/lib/organizations/workspace";
import { partnerEventPath } from "@/lib/routes";

async function UnlessPartner({ params, children }: { params: Promise<{ eventId: string }>; children: ReactNode }) {
  const { eventId } = await params;
  await sendPartnersToWorkspace(partnerEventPath(eventId));
  return children;
}

/** An event's pages for regular accounts and visitors. Partner accounts get the event in their workspace, when it's theirs (MED-18). */
export default function EventLayout({ params, children }: LayoutProps<"/events/[eventId]">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <UnlessPartner params={params}>{children}</UnlessPartner>
    </Suspense>
  );
}
