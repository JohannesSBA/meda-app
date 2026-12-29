import Link from "next/link";
import { ChevronRightIcon } from "@/app/(app)/_components/icons";
import { roleText } from "@/app/(partner)/partner/settings/_components/invite-row";
import type { SessionUser } from "@/lib/auth/session";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { formatDay } from "@/lib/format";
import { LOCALE_NAMES, type Locale } from "@/lib/i18n/locales";
import { dealState, type Access } from "@/lib/organizations/rules";
import type { OwnerSettings } from "@/lib/organizations/workspace";
import { accountSettingTitle, PARTNER_SETTINGS_COPY, venueSettingTitle } from "@/lib/partner-settings-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { ACCOUNT_SETTINGS, PARTNER_ROUTES, partnerSettingPath, SIGNED_IN_ROUTES, VENUE_SETTINGS, type AccountSetting, type VenueSetting } from "@/lib/routes";
import { STAFF_WELCOME_COPY } from "@/lib/staff-welcome-copy";
import { addisAbabaDate } from "@/lib/time";

type Entry = { href: string; title: string; /** What's there now, or what it's for. */ about: string };

function Entries({ id, title, entries }: { id: string; title: string; entries: Entry[] }) {
  return (
    <section aria-labelledby={id} className="grid content-start gap-3">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      <ul className="divide-y divide-rule border-y border-rule">
        {entries.map(({ href, title: name, about }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-11 items-center justify-between gap-4 py-3 hover:bg-clay/5 focus-visible:outline-2 focus-visible:outline-ink md:px-2">
              <span className="grid min-w-0 gap-0.5">
                <span className="text-lg font-medium">{name}</span>
                <span className="truncate text-base text-muted">{about}</span>
              </span>
              <ChevronRightIcon className="size-5 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function aboutVenue({ deal, spaces, place, team }: OwnerSettings, now: Date, locale: Locale): Record<VenueSetting, string> {
  const [copy, words] = [PARTNER_SETTINGS_COPY[locale], PARTNER_WORKSPACE_COPY[locale].deal];
  const paid = deal ? dealState(deal.paidUntil, addisAbabaDate(now)) : "unpaid";
  return {
    pitches: copy.pitches(spaces.filter(({ retiredAt }) => !retiredAt).length),
    place: place?.isSaved ? place.area : copy.noPlace,
    team: [copy.people(team.members.length), ...(team.invites.length > 0 ? [copy.invited(team.invites.length)] : [])].join(" · "),
    deal: paid === "unpaid" || !deal?.paidUntil ? words.unpaid : words[paid](formatDay(deal.paidUntil, locale)),
    payouts: copy.payouts,
  };
}

type SettingsMenuProps = {
  user: SessionUser;
  access: Access;
  /** Null for staff, who don't see the venue's settings. */
  venue: OwnerSettings | null;
  /** Null when it isn't offered to them (MED-44). */
  secondStep: { isOn: boolean } | null;
  /** Whether the screen that welcomed them is there to go back to (MED-82). */
  hasWelcome: boolean;
  now: Date;
  locale: Locale;
};

/** Every setting someone has, a line each: the venue's for its owner, and those of their own account (MED-84). */
export function SettingsMenu({ user, access, venue, secondStep, hasWelcome, now, locale }: SettingsMenuProps) {
  const copy = PARTNER_SETTINGS_COPY[locale];
  const about: Record<AccountSetting, string> = { name: user.name, email: user.email, password: copy.password, devices: copy.devices, language: LOCALE_NAMES[locale], notifications: copy.notifications, delete: copy.delete };
  const account = ACCOUNT_SETTINGS.map((setting): Entry => ({ href: partnerSettingPath(setting), title: accountSettingTitle(setting, locale), about: about[setting] }));
  if (secondStep) {
    account.splice(ACCOUNT_SETTINGS.indexOf("password") + 1, 0, { href: SIGNED_IN_ROUTES.setUpSecondStep, title: SECOND_STEP_COPY[locale].settings.title, about: copy.secondStep[secondStep.isOn ? "on" : "off"] });
  }
  if (hasWelcome) account.unshift({ href: PARTNER_ROUTES.welcome, title: STAFF_WELCOME_COPY[locale].settings.title, about: roleText(access, locale) });
  const aboutIt = venue ? aboutVenue(venue, now, locale) : null;
  return (
    <div className={`grid gap-10 ${aboutIt ? "lg:grid-cols-2" : "max-w-xl"}`}>
      {aboutIt ? <Entries id="settings-venue" title={copy.venue} entries={VENUE_SETTINGS.map((setting) => ({ href: partnerSettingPath(setting), title: venueSettingTitle(setting, locale), about: aboutIt[setting] }))} /> : null}
      <Entries id="settings-account" title={copy.account} entries={account} />
    </div>
  );
}
