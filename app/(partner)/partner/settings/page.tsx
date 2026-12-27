import type { Metadata } from "next";
import { SettingsSections } from "@/app/(app)/settings/_components/settings-sections";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { OwnerSections } from "@/app/(partner)/partner/settings/_components/owner-sections";
import { getLocale } from "@/lib/i18n/server";
import { mapTiles } from "@/lib/maps/tiles";
import { may } from "@/lib/organizations/rules";
import { loadSetupList } from "@/lib/organizations/setup-service";
import { loadOwnerSettings, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.settings.title), robots: { index: false } };
}

/** The pitches, the deal, the staff and getting paid are loaded for the owner only, so they never reach staff. */
async function WorkspaceSettings() {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  if (!may(workspace, "manageVenue")) return <SettingsSections isPaid={false} />;
  const [owner, setupList] = await Promise.all([loadOwnerSettings(workspace.organizationId), loadSetupList(workspace)]);
  return <SettingsSections first={<OwnerSections {...owner} tiles={mapTiles()} now={new Date()} hasHiddenSetup={Boolean(setupList?.isHidden && setupList.items.length > 0)} locale={locale} />} deleteNote={PARTNER_WORKSPACE_COPY[locale].deleteNote} />;
}

/** The person's own account, and for the owner also the pitches, the staff, the deal and getting paid. */
export default async function PartnerSettingsPage() {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return (
    <Screen title={copy.settings.title} loading={copy.loading}>
      <WorkspaceSettings />
    </Screen>
  );
}
