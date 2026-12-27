import { PUBLIC_LIMITS, type LimitAnswer, type PublicLimitName } from "@/lib/limits/rules";

const MINUTE = 60_000;

type PublicLimitAnswer = Extract<LimitAnswer, { ok: true }> | (Extract<LimitAnswer, { ok: false }> & { newRefusals: number });

/**
 * Counts requests per network address in this process's memory (MED-41). A page view is too common
 * for a database write each. This works because Meda runs as one copy of the app: with two, each
 * would count on its own and let twice as many through, so the counts would have to move to a
 * shared store. A restart starts the counts afresh, which is fine for windows of a minute.
 */
export class AddressCounts {
  private readonly counts = new Map<string, { requests: number; resetsAt: number }>();

  /** `maxAddresses` caps the memory an attack from many addresses can take up. */
  constructor(private readonly maxAddresses = 20_000) {}

  /** Counts one request from `address` and says whether it may go ahead. `newRefusals` is how many to record now, see `refusalsToRecord`. */
  count(limit: PublicLimitName, address: string, now: number): PublicLimitAnswer {
    const key = `${limit}:${networkOf(address)}`;
    const current = this.counts.get(key);
    if (current && current.resetsAt > now) {
      current.requests += 1;
      if (current.requests <= PUBLIC_LIMITS[limit]) return { ok: true };
      return { ok: false, newRefusals: refusalsToRecord(current.requests - PUBLIC_LIMITS[limit]), waitMinutes: Math.max(1, Math.ceil((current.resetsAt - now) / MINUTE)) };
    }
    // Deleted first, so the map stays ordered by when each window began: the first one is the oldest.
    this.counts.delete(key);
    this.makeRoom(now);
    this.counts.set(key, { requests: 1, resetsAt: now + MINUTE });
    return { ok: true };
  }

  get size(): number {
    return this.counts.size;
  }

  private makeRoom(now: number): void {
    for (const [key, { resetsAt }] of this.counts) {
      if (resetsAt > now && this.counts.size < this.maxAddresses) return;
      this.counts.delete(key);
    }
  }
}

/**
 * How many refusals to record at an address's `refused`-th one in its minute: all since the last
 * record at the 1st, 2nd, 4th, 8th and so on, and none in between. So the security log sees at least
 * half of a burst, while ten thousand requests cost it 14 writes instead of ten thousand.
 */
function refusalsToRecord(refused: number): number {
  return Number.isInteger(Math.log2(refused)) ? Math.ceil(refused / 2) : 0;
}

/** One home or phone gets a whole IPv6 network of addresses, so those count together by their first four groups. */
function networkOf(address: string): string {
  if (!address.includes(":") || address.includes(".")) return address;
  const [head, tail] = address.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  return [...start, ...Array<string>(zeros).fill("0"), ...end].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/** The limit on a public path, or null when it has none. proxy.ts must also list the path in its matcher. */
export function publicLimitFor(pathname: string): PublicLimitName | null {
  if (pathname === "/api/events/in-area") return "mapArea";
  if (pathname === "/api/payments/chapa/callback") return "paymentCallback";
  if (pathname === "/" || pathname === "/events" || pathname === "/api/events/search") return "browse";
  if (/^\/api\/people\/[^/]+\/events$/.test(pathname) || /^\/people\/[^/]+$/.test(pathname)) return "browse";
  // Not /events/new, which needs an account.
  return /^\/events\/[^/]+$/.test(pathname) && pathname !== "/events/new" ? "browse" : null;
}
