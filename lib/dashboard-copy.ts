/** Every word the signed-in header and dashboard show, in one place so it can be translated later. */
export const DASHBOARD_COPY = {
  metaTitle: "Dashboard · Meda",
  title: "Dashboard",
  greeting: (name: string) => {
    const first = name.trim().split(/\s+/)[0];
    return first ? `Welcome back, ${first}` : "Welcome back";
  },
  intro: "Your next events, what's on soon, and your groups.",
  loading: "Loading your dashboard",
  shortcuts: { label: "Shortcuts", host: "Host an event", find: "Find an event" },
  nextUp: {
    title: "Next up",
    seeAll: "See all your events",
    emptyTitle: "Nothing booked yet",
    emptyBody: "Book a spot at something below, or host your own and share the link.",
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
    searchPlaceholder: "Search events",
    searchSubmit: "Search",
    openMenu: "Open your account menu",
    closeMenu: "Close your account menu",
    menuLabel: "Your account",
    loadingAccount: "Loading your account",
    accountFailedLabel: "We couldn't load your account. Try again",
    accountFailedRetry: "Retry",
  },
  menu: {
    hostEvent: "Host an event",
    myEvents: "Your events",
    myGroups: "Your groups",
    profile: "View profile",
    settings: "Settings",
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
