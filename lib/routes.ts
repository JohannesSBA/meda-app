/**
 * Paths of the screens a signed-in person moves between. Client components import this,
 * so it must stay free of server-only code. `proxy.ts` keeps its own literal matcher
 * (Next reads it statically); `proxy.test.ts` checks the two agree.
 */
export const SIGNED_IN_ROUTES = {
  dashboard: "/dashboard",
  /** Built in issue #14. */
  myEvents: "/my-events",
  /** Built in issue #15. */
  myGroups: "/my-groups",
  /** Built in issue #16. */
  profile: "/profile",
  /** Built in issue #17. */
  settings: "/settings",
  /** Built in issue #19. */
  notifications: "/notifications",
} as const;

/** Where the header search box sends its `q` query (results page: issue #18). */
export const EVENT_SEARCH_PATH = "/events";
export const EVENT_SEARCH_PARAM = "q";
