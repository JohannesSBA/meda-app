/** Every word the signed-in header and dashboard show, in one place so it can be translated later. */
export const DASHBOARD_COPY = {
  metaTitle: "Dashboard · Meda",
  title: "Dashboard",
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
} as const;
