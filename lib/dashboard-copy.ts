import { defineCopies } from "@/lib/i18n/copy";
/** Every word the signed-in header and dashboard show, in one place so it can be translated later. */
const en = {
  metaTitle: "Dashboard · Meda",
  title: "Dashboard",
  greeting: (name: string) => {
    const first = name.trim().split(/\s+/)[0];
    return first ? `Welcome back, ${first}` : "Welcome back";
  },
  loading: "Loading your dashboard",
  shortcuts: { label: "Shortcuts", host: "Host an event", find: "Find an event" },
  next: {
    label: "Your next event",
    pay: "Pay for it",
    empty: "Nothing booked yet. Book a spot at an event, or host your own and share the link.",
    emptyWithoutBrowsing: "Nothing booked yet. Events you have a spot at show up here.",
  },
  later: { title: "Also coming up", seeAll: "All your events" },
  soon: {
    title: "Happening soon",
    seeAll: "Browse all",
    emptyTitle: "It's quiet right now",
    empty: "Plan something and bring people together.",
  },
  groups: {
    title: "Your groups",
    seeAll: "All groups",
    empty: "Groups keep your regulars together: a team, a run club, a weekly class.",
    start: "Start a group",
  },
  tabs: { label: "Main pages", explore: "Explore", myEvents: "My events", groups: "Groups", profile: "Profile" },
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
  loading: "ዳሽቦርድዎ እየተጫነ ነው",
  shortcuts: { label: "አቋራጮች", host: "ዝግጅት ያዘጋጁ", find: "ዝግጅት ይፈልጉ" },
  next: {
    label: "ቀጣይ ዝግጅትዎ",
    pay: "ክፍያ ይፈጽሙ",
    empty: "እስካሁን ምንም ቦታ አልያዙም። በአንድ ዝግጅት ቦታ ይያዙ፣ ወይም የራስዎን አዘጋጅተው ሊንኩን ያጋሩ።",
    emptyWithoutBrowsing: "እስካሁን ምንም ቦታ አልያዙም። ቦታ የያዙባቸው ዝግጅቶች እዚህ ይታያሉ።",
  },
  later: { title: "ሌሎች የሚመጡ", seeAll: "ሁሉም ዝግጅቶችዎ" },
  soon: {
    title: "በቅርቡ የሚካሄዱ",
    seeAll: "ሁሉንም ያስሱ",
    emptyTitle: "አሁን ጸጥ ብሏል",
    empty: "አንድ ነገር ያቅዱ እና ሰዎችን ያገናኙ።",
  },
  groups: {
    title: "ቡድኖችዎ",
    seeAll: "ሁሉም ቡድኖች",
    empty: "ቡድኖች ቋሚ ተሳታፊዎችዎን አንድ ላይ ያቆያሉ፦ ቡድን፣ የሩጫ ክለብ፣ ሳምንታዊ ትምህርት።",
    start: "ቡድን ይጀምሩ",
  },
  tabs: { label: "ዋና ገጾች", explore: "ያስሱ", myEvents: "ዝግጅቶቼ", groups: "ቡድኖች", profile: "መገለጫ" },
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
