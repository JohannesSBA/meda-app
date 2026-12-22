import type { Metadata } from "next";
import { NotificationsList } from "@/app/(app)/notifications/_components/notifications-list";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { getLocale } from "@/lib/i18n/server";
import { NOTIFICATIONS_COPY } from "@/lib/notifications-copy";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_ROUTES, partnerEventPath } from "@/lib/routes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: NOTIFICATIONS_COPY[await getLocale()].metaTitle, robots: { index: false } };
}

async function WorkspaceNotifications({ searchParams }: { searchParams: PageProps<"/partner/notifications">["searchParams"] }) {
  await requireWorkspace();
  return <NotificationsList searchParams={searchParams} paths={{ list: PARTNER_ROUTES.notifications, event: partnerEventPath }} />;
}

/** The signed-in person's notifications, with links that stay in the workspace. */
export default async function PartnerNotificationsPage({ searchParams }: PageProps<"/partner/notifications">) {
  const copy = NOTIFICATIONS_COPY[await getLocale()];
  return (
    <Screen title={copy.title} intro={copy.intro} loading={copy.loading}>
      <WorkspaceNotifications searchParams={searchParams} />
    </Screen>
  );
}
