import { defineCopies } from "@/lib/i18n/copy";
/** Every word the signed-in header and dashboard show, in one place so it can be translated later. */
const en = {
  metaTitle: "Dashboard · Meda",
  title: "Dashboard",
  greeting: (name: string) => {
    const first = name.trim().split(/\s+/)[0];
    return first ? `Welcome back, ${first}` : "Welcome back";
  },
  intro: "Your next events, what's on soon, and your groups.",
  introWithoutBrowsing: "Your next events and your groups.",
  loading: "Loading your dashboard",
  shortcuts: { label: "Shortcuts", host: "Host an event", find: "Find an event" },
  nextUp: {
    title: "Next up",
    seeAll: "See all your events",
    emptyTitle: "Nothing booked yet",
    emptyBody: "Book a spot at something below, or host your own and share the link.",
    emptyWithoutBrowsing: "Events you have a spot at show up here.",
  },
  soon: {
    title: "Happening soon",
    hint: "Soonest first, with spots still free.",
    seeAll: "Browse all events",
    spotsLeft: (left: number) => (left === 1 ? "1 spot left" : `${left} spots left`),
    emptyTitle: "Nothing open right now",
    emptyBody: "No one has an event with free spots coming up. Be the first to host one.",
  },
  groups: {
    title: "Your groups",
    seeAll: "See all your groups",
    emptyBody: "Groups keep your regulars together: a team, a run club, a weekly class.",
    start: "Start a group",
  },
  header: {
    homeLabel: "Meda home",
    signIn: "Sign in",
    searchLabel: "Search events",
    searchPlaceholder: "Search",
    searchSubmit: "Search",
    openMenu: "Open your account menu",
    closeMenu: "Close your account menu",
    menuLabel: "Your account",
    loadingAccount: "Loading your account",
    accountFailedLabel: "We couldn't load your account. Try again",
    accountFailedRetry: "Retry",
    language: (language: string) => `Switch language to ${language}`,
  },
  menu: {
    workspace: "Workspace",
    hostEvent: "Host an event",
    myEvents: "Your events",
    myGroups: "Your groups",
    profile: "View profile",
    settings: "Settings",
    admin: "Admin",
    signOut: "Log out",
    signingOut: "Logging out…",
  },
  error: {
    title: "We couldn't load your dashboard",
    body: "Your bookings and events are safe. Try again in a moment.",
    retry: "Try again",
    findEvents: "Find an event",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const DASHBOARD_COPY = defineCopies(en, {
  metaTitle: "ዳሽቦርድ · Meda",
  title: "ዳሽቦርድ",
  greeting: (name: string) => {
    const first = name.trim().split(/\s+/)[0];
    return first ? `እንኳን ደህና መጡ፣ ${first}` : "እንኳን ደህና መጡ";
  },
  intro: "ቀጣይ ዝግጅቶችዎ፣ በቅርቡ የሚካሄዱ ዝግጅቶች እና ቡድኖችዎ።",
  introWithoutBrowsing: "ቀጣይ ዝግጅቶችዎ እና ቡድኖችዎ።",
  loading: "ዳሽቦርድዎ እየተጫነ ነው",
  shortcuts: { label: "አቋራጮች", host: "ዝግጅት ያዘጋጁ", find: "ዝግጅት ይፈልጉ" },
  nextUp: {
    title: "ቀጣይ",
    seeAll: "ሁሉንም ዝግጅቶችዎን ይመልከቱ",
    emptyTitle: "እስካሁን ምንም ቦታ አልያዙም",
    emptyBody: "ከታች ካሉት በአንዱ ቦታ ይያዙ፣ ወይም የራስዎን ዝግጅት አዘጋጅተው ሊንኩን ያጋሩ።",
    emptyWithoutBrowsing: "ቦታ የያዙባቸው ዝግጅቶች እዚህ ይታያሉ።",
  },
  soon: {
    title: "በቅርቡ የሚካሄዱ",
    hint: "ቀድሞ የሚጀምረው መጀመሪያ፣ ክፍት ቦታ ያላቸው ብቻ።",
    seeAll: "ሁሉንም ዝግጅቶች ያስሱ",
    spotsLeft: (left: number) => (left === 1 ? "1 ቦታ ቀርቷል" : `${left} ቦታዎች ቀርተዋል`),
    emptyTitle: "አሁን ክፍት ዝግጅት የለም",
    emptyBody: "በቅርቡ ክፍት ቦታ ያለው ዝግጅት የለም። የመጀመሪያውን እርስዎ ያዘጋጁ።",
  },
  groups: {
    title: "ቡድኖችዎ",
    seeAll: "ሁሉንም ቡድኖችዎን ይመልከቱ",
    emptyBody: "ቡድኖች ቋሚ ተሳታፊዎችዎን አንድ ላይ ያቆያሉ፦ ቡድን፣ የሩጫ ክለብ፣ ሳምንታዊ ትምህርት።",
    start: "ቡድን ይጀምሩ",
  },
  header: {
    homeLabel: "የMeda መነሻ ገጽ",
    signIn: "ይግቡ",
    searchLabel: "ዝግጅቶችን ይፈልጉ",
    searchPlaceholder: "ፈልግ",
    searchSubmit: "ፈልግ",
    openMenu: "የመለያ ምናሌዎን ይክፈቱ",
    closeMenu: "የመለያ ምናሌዎን ይዝጉ",
    menuLabel: "መለያዎ",
    loadingAccount: "መለያዎ እየተጫነ ነው",
    accountFailedLabel: "መለያዎን መጫን አልቻልንም። እንደገና ይሞክሩ",
    accountFailedRetry: "እንደገና ሞክር",
    language: (language: string) => `ቋንቋውን ወደ ${language} ቀይር`,
  },
  menu: {
    workspace: "የሥራ ቦታ",
    hostEvent: "ዝግጅት ያዘጋጁ",
    myEvents: "ዝግጅቶችዎ",
    myGroups: "ቡድኖችዎ",
    profile: "መገለጫ ይመልከቱ",
    settings: "ቅንብሮች",
    admin: "አስተዳዳሪ",
    signOut: "ይውጡ",
    signingOut: "በመውጣት ላይ…",
  },
  error: {
    title: "ዳሽቦርድዎን መጫን አልቻልንም",
    body: "ቦታ ማስያዣዎችዎ እና ዝግጅቶችዎ ደህና ናቸው። ትንሽ ቆይተው እንደገና ይሞክሩ።",
    retry: "እንደገና ይሞክሩ",
    findEvents: "ዝግጅት ይፈልጉ",
  },
});
