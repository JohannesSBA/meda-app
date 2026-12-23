import "server-only";
import { headers } from "next/headers";
import { readAuthConfig } from "@/lib/auth/config";
import { getDb, type Database } from "@/lib/db/client";
import { getLocale } from "@/lib/i18n/server";
import { tooManyTriesMessage } from "@/lib/limits/answer";
import { countTry, uncountTry, type LimitTry } from "@/lib/limits/count";
import { accountEvent, type LimitAnswer, type LimitName } from "@/lib/limits/rules";

/**
 * The network address this request came from. Each proxy adds the address it saw at the end of
 * X-Forwarded-For, so the last one is the one the visitor can't make up.
 */
function clientAddress(requestHeaders: Headers): string {
  return requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

type Who<Name extends LimitName> = Omit<LimitTry<Name>["who"], "address">;

/** Counts a try at `limit` by `who`, and by this visitor's address when the limit counts those (lib/limits/rules.ts). */
export async function checkLimit<Name extends LimitName>(limit: Name, who: Who<Name>, { isPartner }: { isPartner?: boolean } = {}): Promise<LimitAnswer> {
  const everyone = { ...who, address: clientAddress(await headers()) } as LimitTry<Name>["who"];
  return countTry(getDb(), { limit, who: everyone, isPartner, secret: readAuthConfig().secret, now: new Date() });
}

/** Uncounts a try `checkLimit` just counted. */
export async function giveBackTry<Name extends LimitName>(limit: Name, who: Who<Name>): Promise<void> {
  const everyone = { ...who, address: clientAddress(await headers()) } as LimitTry<Name>["who"];
  await uncountTry(getDb(), { limit, who: everyone, secret: readAuthConfig().secret });
}

/** The same, answered as what to tell the visitor, or null when they may go ahead. */
export async function refusedByLimit<Name extends LimitName>(limit: Name, who: Who<Name>, options?: { isPartner?: boolean }): Promise<string | null> {
  const answer = await checkLimit(limit, who, options);
  return answer.ok ? null : tooManyTriesMessage(answer.waitMinutes, await getLocale());
}

/** Counts one hold of spots by this person at this event, inside the booking's own transaction `tx`. */
export async function countHold(tx: Database, { userId, eventId, now }: { userId: string; eventId: string; now: Date }): Promise<LimitAnswer> {
  return countTry(tx, { limit: "holdSpots", who: { accountEvent: accountEvent(userId, eventId) }, cleanUp: false, secret: readAuthConfig().secret, now });
}
