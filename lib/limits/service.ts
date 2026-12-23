import "server-only";
import { headers } from "next/headers";
import { readAuthConfig } from "@/lib/auth/config";
import { getDb } from "@/lib/db/client";
import { countTry, type LimitTry } from "@/lib/limits/count";
import type { LimitAnswer, LimitName } from "@/lib/limits/rules";

/**
 * The network address this request came from. Each proxy adds the address it saw at the end of
 * X-Forwarded-For, so the last one is the one the visitor can't make up.
 */
function clientAddress(requestHeaders: Headers): string {
  return requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

/** Counts a try at `limit` by `who`, and by this visitor's address when the limit counts those (lib/limits/rules.ts). */
export async function checkLimit<Name extends LimitName>(limit: Name, who: Omit<LimitTry<Name>["who"], "address">): Promise<LimitAnswer> {
  const everyone = { ...who, address: clientAddress(await headers()) } as LimitTry<Name>["who"];
  return countTry(getDb(), { limit, who: everyone, secret: readAuthConfig().secret, now: new Date() });
}
