import "server-only";
import { headers } from "next/headers";
import { readAuthConfig } from "@/lib/auth/config";
import { getDb, type Database } from "@/lib/db/client";
import { getLocale } from "@/lib/i18n/server";
import { clientAddress } from "@/lib/limits/address";
import { tooManyTriesMessage } from "@/lib/limits/answer";
import { countTry, uncountTry, type LimitTry } from "@/lib/limits/count";
import { accountEvent, type LimitAnswer, type LimitName, type LimitSubject } from "@/lib/limits/rules";
import { recordRefusal } from "@/lib/security-log/service";

type Who<Name extends LimitName> = Omit<LimitTry<Name>["who"], "address">;

/** `email` says whose account it is about, for a limit that counts neither. */
type Options = { isPartner?: boolean; email?: string };

/** Whose account a try is about, as far as `who` says. */
function accountOf(who: Partial<Record<LimitSubject, string>>, email?: string): { userId?: string; email?: string } {
  const userId = who.account ?? who.accountEvent?.split(":")[0];
  return userId ? { userId } : { email: who.email ?? email };
}

/** Counts a try at `limit` by `who`, and by this visitor's address when the limit counts those (lib/limits/rules.ts). */
export async function checkLimit<Name extends LimitName>(limit: Name, who: Who<Name>, { isPartner, email }: Options = {}): Promise<LimitAnswer> {
  const everyone = { ...who, address: clientAddress(await headers()) } as LimitTry<Name>["who"];
  const answer = await countTry(getDb(), { limit, who: everyone, isPartner, secret: readAuthConfig().secret, now: new Date() });
  if (!answer.ok) recordRefusal(limit, accountOf(who, email));
  return answer;
}

/** Uncounts a try `checkLimit` just counted. */
export async function giveBackTry<Name extends LimitName>(limit: Name, who: Who<Name>): Promise<void> {
  const everyone = { ...who, address: clientAddress(await headers()) } as LimitTry<Name>["who"];
  await uncountTry(getDb(), { limit, who: everyone, secret: readAuthConfig().secret });
}

/** The same, answered as what to tell the visitor, or null when they may go ahead. */
export async function refusedByLimit<Name extends LimitName>(limit: Name, who: Who<Name>, options?: Options): Promise<string | null> {
  const answer = await checkLimit(limit, who, options);
  return answer.ok ? null : tooManyTriesMessage(answer.waitMinutes, await getLocale());
}

/** Counts one hold of spots by this person at this event, inside the booking's own transaction `tx`. */
export async function countHold(tx: Database, { userId, eventId, now }: { userId: string; eventId: string; now: Date }): Promise<LimitAnswer> {
  const answer = await countTry(tx, { limit: "holdSpots", who: { accountEvent: accountEvent(userId, eventId) }, cleanUp: false, secret: readAuthConfig().secret, now });
  if (!answer.ok) recordRefusal("holdSpots", { userId });
  return answer;
}
