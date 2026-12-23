/** What a limit can count by. `account` is a person's id; `event` is one event's id. */
export type LimitSubject = "email" | "account" | "address" | "event";

/** At most this many tries for each named subject within `minutes`, counted from the first try. */
type LimitRule = { minutes: number } & Partial<Record<LimitSubject, number>>;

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
  /** Typing the current password while signed in. */
  confirmPassword: { minutes: 15, email: 10, address: 100 },
} as const satisfies Record<string, LimitRule>;

export type LimitName = keyof typeof LIMITS;

/** Whether a try may go ahead, and if not, how long until it may. */
export type LimitAnswer = { ok: true } | { ok: false; waitMinutes: number };
