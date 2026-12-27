import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SettingsSections } from "@/app/(app)/settings/_components/settings-sections";
import { LoadingRows } from "@/app/(partner)/partner/_components/screen";
import { VenueSection } from "@/app/(partner)/partner/settings/_components/venue-section";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { getLocale } from "@/lib/i18n/server";
import { mapTiles } from "@/lib/maps/tiles";
import { may } from "@/lib/organizations/rules";
import { loadOwnerSettings, requireWorkspace } from "@/lib/organizations/workspace";
import { accountSettingTitle, PARTNER_SETTINGS_COPY, venueSettingTitle } from "@/lib/partner-settings-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { ACCOUNT_SETTINGS, PARTNER_ROUTES, VENUE_SETTINGS } from "@/lib/routes";

type Props = PageProps<"/partner/settings/[setting]">;

const findVenueSetting = (value: string) => VENUE_SETTINGS.find((setting) => setting === value);
const findAccountSetting = (value: string) => ACCOUNT_SETTINGS.find((setting) => setting === value);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ setting }, locale] = await Promise.all([params, getLocale()]);
  const [venue, account] = [findVenueSetting(setting), findAccountSetting(setting)];
  const copy = PARTNER_WORKSPACE_COPY[locale];
  const title = venue ? venueSettingTitle(venue, locale) : account ? accountSettingTitle(account, locale) : copy.settings.title;
  return { title: copy.metaTitle(title), robots: { index: false } };
}

/** Staff get a 404 for the venue's settings, and nothing of them is loaded. */
async function Setting({ params }: Pick<Props, "params">) {
  const [{ setting }, workspace, locale] = await Promise.all([params, requireWorkspace(), getLocale()]);
  const account = findAccountSetting(setting);
  const isOwner = may(workspace, "manageVenue");
  if (account) return <SettingsSections only={account} deleteNote={isOwner ? PARTNER_WORKSPACE_COPY[locale].deleteNote : undefined} />;
  const venue = findVenueSetting(setting);
  if (!venue || !isOwner) notFound();
  // The owner is the one who is paid.
  if (venue === "payouts") return <SettingsSections only="payouts" />;
  return <VenueSection setting={venue} settings={await loadOwnerSettings(workspace.organizationId)} tiles={mapTiles()} now={new Date()} locale={locale} />;
}

/** One setting of the venue or of the person's account, on a page of its own (MED-84). */
export default async function PartnerSettingPage({ params }: Props) {
  const locale = await getLocale();
  return (
    <main className="grid w-full flex-1 content-start gap-6 px-4 py-8 md:gap-8 md:px-0 md:py-12">
      <Link href={PARTNER_ROUTES.settings} className={`${TEXT_LINK} min-h-11 content-center justify-self-start`}>
        {PARTNER_SETTINGS_COPY[locale].back}
      </Link>
      <Suspense fallback={<LoadingRows label={PARTNER_WORKSPACE_COPY[locale].loading} />}>
        <Setting params={params} />
      </Suspense>
    </main>
  );
}
