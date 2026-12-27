/**
 * What a limit can count by. `account` is a person's id. `browser` is one the account was signed in
 * from before (lib/auth/known-browser.ts). `accountEvent` is a person at one event
 * (`accountEvent()` below), never the event alone, or anyone could use up its host's tries.
 */
export type LimitSubject = "email" | "account" | "address" | "accountEvent" | "browser";

/**
 * At most this many tries for each named subject within `minutes`, counted from the first try.
 * `partner` replaces the number per account, or per account and event, for people in a partner.
 */
type LimitRule = { minutes: number; partner?: number } & Partial<Record<LimitSubject, number>>;

const HOUR = 60;
const DAY = 24 * HOUR;

/** Paid bookings one person can hold without paying, over all events. Each hold lasts 15 minutes. */
export const MAX_UNPAID_HOLDS = 3;

/**
 * Devices one account can be signed in on at once (MED-43). Signing in on one more signs out the
 * one used longest ago (lib/devices/queries.ts). `partner` is anyone in a partner's team.
 */
export const DEVICE_LIMITS = { admin: 2, partner: 3, regular: 10 } as const;

/**
 * Every limit Meda has on how often something can be tried, in one place (MED-39). A limit per
 * email or account stops one target or person; one per network address stops trying many of them,
 * and is high because in Ethiopia many phones share one address.
 */
export const LIMITS = {
  signIn: { minutes: 15, email: 10, address: 100 },
  signUp: { minutes: 60, email: 5, address: 50 },
  /** Typing an emailed code. Each code also stops working after three wrong tries. */
  useCode: { minutes: 15, email: 15, address: 100 },
  /** Asking for a code, which sends an email. */
  sendCode: { minutes: 15, email: 5, address: 50 },
  /** The same three from a browser the account was signed in from before, so a stranger can't use them up (MED-42). */
  signInKnownBrowser: { minutes: 15, browser: 10 },
  useCodeKnownBrowser: { minutes: 15, browser: 15 },
  sendCodeKnownBrowser: { minutes: 15, browser: 5 },
  /** Typing the current password while signed in. */
  confirmPassword: { minutes: 15, email: 10, address: 100 },
  /**
   * The code after the password (MED-44). Better Auth also ends a sign-in after five wrong codes,
   * and checks none for an account for 15 minutes after ten in a row.
   */
  secondStep: { minutes: 15, address: 100 },
  /** The first code from a new app, while signed in. */
  setUpSecondStep: { minutes: 15, account: 10 },

  /** Booking spots, free or paid (MED-40, like the rest below). */
  book: { minutes: HOUR, account: 20 },
  /** Holding spots at one paid event without paying, so nobody keeps it looking sold out. */
  holdSpots: { minutes: DAY, accountEvent: 3 },
  /** Opening Chapa to pay. */
  startPayment: { minutes: 15, account: 10 },
  newEvent: { minutes: DAY, account: 10, partner: 100 },
  newGroup: { minutes: DAY, account: 5 },
  joinGroup: { minutes: HOUR, account: 20 },
  /** A host's message to an event's guests, which notifies every one of them. */
  messageGuests: { minutes: DAY, accountEvent: 5, partner: 10 },
  /** `email` is the person invited, whoever invites them. */
  inviteStaff: { minutes: DAY, account: 20, email: 3 },
  changeBankAccount: { minutes: DAY, account: 3 },
  uploadPicture: { minutes: HOUR, account: 30, partner: 60 },
  /** High, because a host scans a queue at the door. */
  checkIn: { minutes: 1, account: 120 },
  /** Bookings a partner's team types in. */
  bookByHand: { minutes: HOUR, account: 300 },
  /** Expenses and other income an owner types in (MED-62). */
  recordMoney: { minutes: HOUR, account: 300 },
  /** Downloading the event list, which reads every event a partner has (MED-57). */
  exportEvents: { minutes: HOUR, account: 30 },
  /** Downloading a table of the report, which can hold a year of bookings (MED-63). */
  exportReport: { minutes: HOUR, account: 30 },
} as const satisfies Record<string, LimitRule>;

/**
 * Requests a minute from one network address to pages anyone can open (MED-41), counted in memory
 * (lib/limits/public.ts). High, because in Ethiopia many phones share one address.
 */
export const PUBLIC_LIMITS = {
  /** Opening the event list, an event or a profile, and asking for more events or a search. */
  browse: 300,
  /**
   * The same pages loaded by one already open: a link that is followed, or loaded ahead because it
   * is on screen, many at a time. Next hides from proxy.ts which of the two it is.
   */
  inApp: 1500,
  /** Dragging the map asks for a new area each time it stops. */
  mapArea: 120,
  /** Chapa saying a payment finished. Unsigned, and each call can ask Chapa about the payment. */
  paymentCallback: 60,
} as const;

export type PublicLimitName = keyof typeof PUBLIC_LIMITS;

export type LimitName = keyof typeof LIMITS;

/** The `accountEvent` subject for this person at this event. */
export function accountEvent(accountId: string, eventId: string): string {
  return `${accountId}:${eventId}`;
}

/** Whether a try may go ahead, and if not, how long until it may. */
export type LimitAnswer = { ok: true } | { ok: false; waitMinutes: number };
