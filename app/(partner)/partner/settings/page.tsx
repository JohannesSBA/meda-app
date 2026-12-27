import type { Metadata } from "next";
import Link from "next/link";
import { Section, SettingsSections } from "@/app/(app)/settings/_components/settings-sections";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { roleText } from "@/app/(partner)/partner/settings/_components/invite-row";
import { OwnerSections } from "@/app/(partner)/partner/settings/_components/owner-sections";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { mapTiles } from "@/lib/maps/tiles";
import { may, type Access } from "@/lib/organizations/rules";
import { hasStaffWelcome, loadSetupList } from "@/lib/organizations/setup-service";
import { loadOwnerSettings, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";
import { STAFF_WELCOME_COPY } from "@/lib/staff-welcome-copy";

export async function generateMetadata(): Promise<Metadata> {
  const copy = PARTNER_WORKSPACE_COPY[await getLocale()];
  return { title: copy.metaTitle(copy.settings.title), robots: { index: false } };
}

/** What they are here, and the way back to the screen that welcomed them (MED-82). */
function StaffRole({ access, locale }: { access: Access; locale: Locale }) {
  const copy = STAFF_WELCOME_COPY[locale].settings;
  return (
    <Section id="settings-role-title" title={copy.title}>
      <p className="text-lg font-medium">{roleText(access, locale)}</p>
      <Link href={PARTNER_ROUTES.welcome} className={`${TEXT_LINK} inline-flex min-h-11 items-center justify-self-start`}>
        {copy.open}
      </Link>
    </Section>
  );
}

/** The pitches, the deal, the staff and getting paid are loaded for the owner only, so they never reach staff. */
async function WorkspaceSettings() {
  const [workspace, locale] = await Promise.all([requireWorkspace(), getLocale()]);
  if (!may(workspace, "manageVenue")) return <SettingsSections first={(await hasStaffWelcome(workspace)) ? <StaffRole access={workspace} locale={locale} /> : null} isPaid={false} />;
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
