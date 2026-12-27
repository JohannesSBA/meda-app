import { DEVICES_COPY } from "@/lib/devices/copy";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import { SPACE_SETUP_COPY } from "@/lib/partner-space-setup-copy";
import { PARTNER_SPACES_COPY } from "@/lib/partner-spaces-copy";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import type { AccountSetting, VenueSetting } from "@/lib/routes";
import { SETTINGS_COPY } from "@/lib/settings-copy";

/** The menu a partner's Settings opens on (MED-84). Under each entry is what's there now, or what it's for. */
const en = {
  venue: "Your venue",
  account: "Your account",
  back: "All settings",
  pitches: (count: number) => (count === 0 ? "None yet" : count === 1 ? "1 in use" : `${count} in use`),
  noPlace: "Not set yet",
  people: (count: number) => (count === 1 ? "Just you" : `${count} people`),
  invited: (count: number) => (count === 1 ? "1 invite waiting" : `${count} invites waiting`),
  payouts: "Your bank account and the host terms",
  password: "Change the one you sign in with",
  secondStep: { on: "On", off: "Off" },
  devices: "See them, and sign out the ones you don't use",
  notifications: "What Meda tells you about",
  delete: "For good, with its bookings",
};

/** Amharic is a draft until a native speaker has read it (issue #35). */
export const PARTNER_SETTINGS_COPY = defineCopies(en, {
  venue: "ቦታዎ",
  account: "መለያዎ",
  back: "ሁሉም ቅንብሮች",
  pitches: (count) => (count === 0 ? "እስካሁን የለም" : `${count} በአገልግሎት ላይ`),
  noPlace: "ገና አልተሞላም",
  people: (count) => (count === 1 ? "እርስዎ ብቻ" : `${count} ሰዎች`),
  invited: (count) => `${count} ግብዣ በመጠባበቅ ላይ`,
  payouts: "የባንክ ሂሳብዎና የአዘጋጆች ውል",
  password: "የሚገቡበትን ይቀይሩ",
  secondStep: { on: "በርቷል", off: "ጠፍቷል" },
  devices: "ይመልከቷቸው፣ ከማይጠቀሙባቸውም ይውጡ",
  notifications: "Meda ስለምን እንደሚያሳውቅዎ",
  delete: "ለዘለቄታው፣ ከተያዙት ቦታዎች ጋር",
});

export function venueSettingTitle(setting: VenueSetting, locale: Locale): string {
  const workspace = PARTNER_WORKSPACE_COPY[locale];
  return {
    pitches: PARTNER_SPACES_COPY[locale].title,
    place: SPACE_SETUP_COPY[locale].place.title,
    team: workspace.team.title,
    deal: workspace.deal.title,
    payouts: SETTINGS_COPY[locale].payouts.title,
  }[setting];
}

export function accountSettingTitle(setting: AccountSetting, locale: Locale): string {
  return setting === "devices" ? DEVICES_COPY[locale].title : SETTINGS_COPY[locale][setting].title;
}
