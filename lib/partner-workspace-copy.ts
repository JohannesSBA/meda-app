import type { HostEventResult } from "@/lib/events/service";
import type { EventRow } from "@/lib/db/schema";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import type { DealPeriod, OrganizationRole, StaffRole } from "@/lib/organizations/rules";

type EventRefusal = Exclude<Extract<HostEventResult, { ok: false }>["reason"], "not-organizer" | "cannot-sell" | "space-taken">;

/** Words in the partner workspace (MED-18). */
const en = {
  metaTitle: (screen: string) => `${screen} · Meda`,
  nav: { label: "Workspace", calendar: "Calendar", events: "Events", bookings: "Bookings", guests: "Guests", reports: "Reports", money: "Money", settings: "Settings" },
  loading: "Loading",
  paused: "Meda has paused this account, so you can't add events and guests can't book. You can still see everything and check in guests who already booked.",
  views: { label: "Which events", upcoming: "Upcoming", past: "Past" },
  pastEnd: { title: (page: number) => `Nothing on page ${page}`, firstPage: "Go to the first page" },
  spotsBooked: (taken: number, capacity: number) => `${taken} of ${capacity} booked`,
  spots: (count: number) => (count === 1 ? "1 spot" : `${count} spots`),
  eventStatus: { cancelled: "Cancelled", review: "Being checked by Meda", salesPaused: "Bookings stopped after reports" },
  calendar: {
    title: "Calendar",
    show: "What to show",
    month: { name: "Month", previous: "Previous month", next: "Next month", today: "This month", empty: "Nothing scheduled this month." },
    week: { name: "Week", previous: "Previous week", next: "Next week", today: "This week", empty: "Nothing scheduled this week." },
    day: { name: "Day", previous: "Previous day", next: "Next day", today: "Today" },
    weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    more: (count: number) => `${count} more`,
    allOn: (day: string) => `See everything on ${day}`,
    todayMark: "Today",
    freeDay: "Nothing scheduled",
  },
  events: {
    title: "Events",
    add: "Add event",
    onDay: (day: string) => `Events on ${day}`,
    empty: {
      upcoming: { title: "Nothing coming up", body: "Events you or your staff add show here." },
      past: { title: "No past events yet", body: "Events move here once they end." },
    },
  },
  event: { back: "All events", notFound: { title: "This event isn't yours", body: "It may belong to someone else, or it doesn't exist." } },
  newEvent: {
    title: "Add an event",
    intro: "Set the time, place, price and spots.",
    submit: { idle: "Add event", pending: "Adding…" },
    refusals: {
      paused: "Meda has paused this account, so you can't add events.",
      "not-open": "Adding events isn't open to everyone yet. Try again later.",
      "no-owner": "This account has no owner right now. Ask Meda to invite one, then add events.",
      "not-partner": "You're no longer part of this account, so the event wasn't added.",
      "not-allowed": "Your role doesn't include adding events. Ask the owner.",
      "feature-disabled": "Recurring events are turned off right now. Add this one without repeating it, or try again later.",
    } satisfies Record<EventRefusal, string>,
  },
  bookings: {
    title: "Bookings",
    empty: {
      upcoming: { title: "No bookings yet", body: "When someone books one of your upcoming events, it shows here." },
      past: { title: "No past bookings", body: "Bookings move here once their event ends." },
    },
  },
  settings: { title: "Settings" },
  deal: {
    title: "Your deal",
    amountPer: { month: (amount: string) => `${amount} a month`, year: (amount: string) => `${amount} a year` } satisfies Record<DealPeriod, (amount: string) => string>,
    paid: (day: string) => `Paid until ${day}`,
    overdue: (day: string) => `Payment has been due since ${day}`,
    unpaid: "No payment recorded yet",
    note: "You pay Meda directly, outside the app. Meda updates this when your payment arrives.",
  },
  team: {
    title: "Staff",
    intro: "Give each person a role. Only you see your deal and how you're paid, and only you set up pitches and staff.",
    roles: { owner: "Owner", manager: "Manager", receptionist: "Receptionist", accountant: "Accountant" } satisfies Record<OrganizationRole, string>,
    withReports: "sees the reports",
    role: "Role",
    roleHints: {
      manager: "Runs events, takes bookings, and writes down expenses and income.",
      receptionist: "Answers the phone, takes bookings and payments, and checks guests in.",
      accountant: "Reads the reports, and writes down expenses and income.",
    } satisfies Record<StaffRole, string>,
    /** What the role doesn't get, which `may` in lib/organizations/rules.ts decides. */
    roleLimits: {
      manager: "Can't see the reports, unless you allow it.",
      receptionist: "Can't see the reports or expenses, or add events.",
      accountant: "Can't see the calendar, bookings or guest list.",
    } satisfies Record<StaffRole, string>,
    seesReports: "Can see the reports and totals",
    changeRole: "Change role",
    changeRoleOf: (name: string) => `Change the role of ${name}`,
    saveRole: "Save role",
    savingRole: "Saving…",
    roleSaved: "Role saved.",
    invited: (day: string) => `Invited, link works until ${day}`,
    expired: "Invite expired",
    email: "Staff member's email",
    emailHint: "Use an address without a Meda account. To send a new link, enter the same address again.",
    invite: "Send invite",
    inviting: "Sending…",
    withdraw: "Withdraw invite",
    withdrawFor: (email: string) => `Withdraw the invite for ${email}`,
    remove: "Remove",
    removeWarning: (name: string) => `${name} loses access right away. The events they added stay.`,
    removeConfirm: (name: string) => `Remove ${name}`,
    sent: (email: string) => `Invite sent to ${email}.`,
    notSent: (email: string) => `The invite for ${email} is saved, but the email didn't go out. Send it again to retry.`,
    withdrawn: "Invite withdrawn.",
    removed: "Removed from your staff.",
    errors: {
      required: "Enter their email address.",
      email: "Enter an email address like name@example.com.",
      role: "Choose a role.",
      gone: "They're no longer on your staff.",
      "email-used": "That address can't be invited because it already has a Meda account. Use another one.",
      "email-invited": "That address already has an invite.",
      "team-full": "You've reached the most people an account can have. Remove someone first.",
      "not-owner": "Only the owner can do that.",
      "feature-disabled": "Invites are turned off right now. Try again later.",
    },
  },
  deleteNote: "Your events, bookings and deal stay with Meda if you delete your account. Ask Meda to invite a new owner first.",
  error: { title: "We couldn't load this", body: "Nothing was changed. Try again in a moment.", retry: "Try again" },
};

/** The Amharic is a draft for a native speaker to check. */
export const PARTNER_WORKSPACE_COPY = defineCopies(en, {
  metaTitle: (screen) => `${screen} · Meda`,
  nav: { label: "የሥራ ቦታ", calendar: "ቀን መቁጠሪያ", events: "ዝግጅቶች", bookings: "የተያዙ", guests: "እንግዶች", reports: "ሪፖርቶች", money: "ገንዘብ", settings: "ቅንብሮች" },
  loading: "በመጫን ላይ",
  paused: "Meda ይህን መለያ ለጊዜው አቁሞታል፤ ስለዚህ ዝግጅቶችን መጨመር አይችሉም፣ እንግዶችም ቦታ መያዝ አይችሉም። ሁሉንም ነገር ማየትና አስቀድመው ቦታ የያዙ እንግዶችን መቀበል አሁንም ይችላሉ።",
  views: { label: "የትኞቹ ዝግጅቶች", upcoming: "የሚመጡ", past: "ያለፉ" },
  pastEnd: { title: (page) => `በገጽ ${page} ላይ ምንም የለም`, firstPage: "ወደ መጀመሪያው ገጽ ሂድ" },
  spotsBooked: (taken, capacity) => `ከ${capacity} ${taken} ተይዘዋል`,
  spots: (count) => `${count} ቦታ`,
  eventStatus: { cancelled: "ተሰርዟል", review: "Meda እያጣራው ነው", salesPaused: "ከሪፖርቶች በኋላ ማስያዝ ቆሟል" },
  calendar: {
    title: "ቀን መቁጠሪያ",
    show: "ምን ይታይ",
    month: { name: "ወር", previous: "ያለፈው ወር", next: "ቀጣዩ ወር", today: "ይህ ወር", empty: "በዚህ ወር የታቀደ ነገር የለም።" },
    week: { name: "ሳምንት", previous: "ያለፈው ሳምንት", next: "ቀጣዩ ሳምንት", today: "ይህ ሳምንት", empty: "በዚህ ሳምንት የታቀደ ነገር የለም።" },
    day: { name: "ቀን", previous: "ያለፈው ቀን", next: "ቀጣዩ ቀን", today: "ዛሬ" },
    weekdays: ["ሰኞ", "ማክሰ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ", "እሑድ"],
    more: (count) => `${count} ተጨማሪ`,
    allOn: (day) => `በ${day} ያለውን ሁሉ ይመልከቱ`,
    todayMark: "ዛሬ",
    freeDay: "የታቀደ ነገር የለም",
  },
  events: {
    title: "ዝግጅቶች",
    add: "ዝግጅት ጨምር",
    onDay: (day) => `የ${day} ዝግጅቶች`,
    empty: {
      upcoming: { title: "የሚመጣ ዝግጅት የለም", body: "እርስዎ ወይም ሠራተኞችዎ የሚጨምሯቸው ዝግጅቶች እዚህ ይታያሉ።" },
      past: { title: "እስካሁን ያለፈ ዝግጅት የለም", body: "ዝግጅቶች ሲያልቁ ወደዚህ ይመጣሉ።" },
    },
  },
  event: { back: "ሁሉም ዝግጅቶች", notFound: { title: "ይህ ዝግጅት የእርስዎ አይደለም", body: "የሌላ ሰው ሊሆን ይችላል፣ ወይም የለም።" } },
  newEvent: {
    title: "ዝግጅት ይጨምሩ",
    intro: "ሰዓቱን፣ ቦታውን፣ ዋጋውን እና የቦታዎችን ብዛት ያስገቡ።",
    submit: { idle: "ዝግጅት ጨምር", pending: "በመጨመር ላይ…" },
    refusals: {
      paused: "Meda ይህን መለያ ለጊዜው ስላቆመው ዝግጅቶችን መጨመር አይችሉም።",
      "not-open": "ዝግጅት መጨመር ገና ለሁሉም አልተከፈተም። በኋላ እንደገና ይሞክሩ።",
      "no-owner": "ይህ መለያ አሁን ባለቤት የለውም። Meda አንድ እንዲጋብዝ ይጠይቁ፣ ከዚያ ዝግጅቶችን ይጨምሩ።",
      "not-partner": "ከእንግዲህ የዚህ መለያ አባል ስላልሆኑ ዝግጅቱ አልተጨመረም።",
      "not-allowed": "ዝግጅቶችን መጨመር በእርስዎ የሥራ ድርሻ ውስጥ አይካተትም። ባለቤቱን ይጠይቁ።",
      "feature-disabled": "ተደጋጋሚ ዝግጅቶች አሁን ጠፍተዋል። ሳይደጋገም ይጨምሩት፣ ወይም በኋላ እንደገና ይሞክሩ።",
    },
  },
  bookings: {
    title: "የተያዙ ቦታዎች",
    empty: {
      upcoming: { title: "እስካሁን የተያዘ ቦታ የለም", body: "አንድ ሰው በሚመጡት ዝግጅቶችዎ ላይ ቦታ ሲይዝ እዚህ ይታያል።" },
      past: { title: "ያለፈ የተያዘ ቦታ የለም", body: "ዝግጅታቸው ሲያልቅ ወደዚህ ይመጣሉ።" },
    },
  },
  settings: { title: "ቅንብሮች" },
  deal: {
    title: "ስምምነትዎ",
    amountPer: { month: (amount) => `በወር ${amount}`, year: (amount) => `በዓመት ${amount}` },
    paid: (day) => `እስከ ${day} ተከፍሏል`,
    overdue: (day) => `ክፍያው ከ${day} ጀምሮ ይጠበቃል`,
    unpaid: "እስካሁን የተመዘገበ ክፍያ የለም",
    note: "ለMeda በቀጥታ ከመተግበሪያው ውጭ ይከፍላሉ። ክፍያዎ ሲደርስ Meda ይህን ያዘምናል።",
  },
  team: {
    title: "ሠራተኞች",
    intro: "ለእያንዳንዱ ሰው የሥራ ድርሻ ይስጡ። ስምምነትዎንና እንዴት እንደሚከፈልዎ የሚያዩት፣ ሜዳዎችንና ሠራተኞችንም የሚያስተካክሉት እርስዎ ብቻ ነዎት።",
    roles: { owner: "ባለቤት", manager: "ሥራ አስኪያጅ", receptionist: "እንግዳ ተቀባይ", accountant: "ሒሳብ ሠራተኛ" },
    withReports: "ሪፖርቶችን ያያል",
    role: "የሥራ ድርሻ",
    roleHints: {
      manager: "ዝግጅቶችን ያዘጋጃል፣ ቦታ ያስይዛል፣ ወጪና ገቢም ይመዘግባል።",
      receptionist: "ስልክ ይመልሳል፣ ቦታ ያስይዛል፣ ክፍያ ይቀበላል፣ እንግዶችንም መግቢያ ላይ ይቀበላል።",
      accountant: "ሪፖርቶችን ያያል፣ ወጪና ገቢም ይመዘግባል።",
    },
    roleLimits: {
      manager: "እርስዎ ካልፈቀዱ ሪፖርቶችን አያይም።",
      receptionist: "ሪፖርቶችንና ወጪዎችን አያይም፣ ዝግጅትም አይጨምርም።",
      accountant: "ቀን መቁጠሪያውን፣ የተያዙ ቦታዎችንና የእንግዶች ዝርዝርን አያይም።",
    },
    seesReports: "ሪፖርቶችንና ድምሮችን ማየት ይችላል",
    changeRole: "የሥራ ድርሻ ቀይር",
    changeRoleOf: (name) => `የ${name}ን የሥራ ድርሻ ቀይር`,
    saveRole: "የሥራ ድርሻውን አስቀምጥ",
    savingRole: "በማስቀመጥ ላይ…",
    roleSaved: "የሥራ ድርሻው ተቀምጧል።",
    invited: (day) => `ተጋብዟል፣ ሊንኩ እስከ ${day} ይሠራል`,
    expired: "የግብዣው ጊዜ አልፏል",
    email: "የሠራተኛው ኢሜይል",
    emailHint: "የMeda መለያ የሌለው አድራሻ ይጠቀሙ። አዲስ ሊንክ ለመላክ ተመሳሳዩን አድራሻ እንደገና ያስገቡ።",
    invite: "ግብዣ ላክ",
    inviting: "በመላክ ላይ…",
    withdraw: "ግብዣውን ሰርዝ",
    withdrawFor: (email) => `ለ${email} የተላከውን ግብዣ ሰርዝ`,
    remove: "አስወግድ",
    removeWarning: (name) => `${name} ወዲያውኑ መግባት ያቆማሉ። የጨመሯቸው ዝግጅቶች ይቆያሉ።`,
    removeConfirm: (name) => `${name}ን አስወግድ`,
    sent: (email) => `ግብዣው ወደ ${email} ተልኳል።`,
    notSent: (email) => `የ${email} ግብዣ ተቀምጧል፣ ነገር ግን ኢሜይሉ አልተላከም። እንደገና ለመሞከር ደግመው ይላኩት።`,
    withdrawn: "ግብዣው ተሰርዟል።",
    removed: "ከሠራተኞችዎ ተወግዷል።",
    errors: {
      required: "የኢሜይል አድራሻቸውን ያስገቡ።",
      email: "እንደ name@example.com ያለ የኢሜይል አድራሻ ያስገቡ።",
      role: "የሥራ ድርሻ ይምረጡ።",
      gone: "ከእንግዲህ ከሠራተኞችዎ መካከል አይደሉም።",
      "email-used": "ያ አድራሻ አስቀድሞ የMeda መለያ ስላለው ሊጋበዝ አይችልም። ሌላ ይጠቀሙ።",
      "email-invited": "ያ አድራሻ አስቀድሞ ግብዣ አለው።",
      "team-full": "አንድ መለያ ሊኖረው የሚችለው የሰው ብዛት ሞልቷል። መጀመሪያ አንድ ሰው ያስወግዱ።",
      "not-owner": "ይህን ማድረግ የሚችለው ባለቤቱ ብቻ ነው።",
      "feature-disabled": "ግብዣዎች አሁን ጠፍተዋል። በኋላ እንደገና ይሞክሩ።",
    },
  },
  deleteNote: "መለያዎን ቢሰርዙ ዝግጅቶችዎ፣ የተያዙ ቦታዎችና ስምምነትዎ በMeda ይቆያሉ። መጀመሪያ Meda አዲስ ባለቤት እንዲጋብዝ ይጠይቁ።",
  error: { title: "ይህን መጫን አልቻልንም", body: "ምንም አልተቀየረም። ከጥቂት ጊዜ በኋላ እንደገና ይሞክሩ።", retry: "እንደገና ሞክር" },
});

/** What keeps an event from going ahead or being booked, or null when nothing does. */
export function eventStatusText(event: Pick<EventRow, "cancelledAt" | "reviewHeldAt" | "salesPausedAt">, locale: Locale): string | null {
  const copy = PARTNER_WORKSPACE_COPY[locale].eventStatus;
  if (event.cancelledAt) return copy.cancelled;
  if (event.reviewHeldAt) return copy.review;
  if (event.salesPausedAt) return copy.salesPaused;
  return null;
}
