import "server-only";
import { headers } from "next/headers";
import { countAttempt, type AttemptKind } from "@/lib/auth/attempt-limits";
import { readAuthConfig } from "@/lib/auth/config";
import { getDb } from "@/lib/db/client";

/**
 * The network address this request came from. Each proxy adds the address it saw at the end of
 * X-Forwarded-For, so the last one is the one the visitor can't make up.
 */
function clientAddress(requestHeaders: Headers): string {
  return requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

/** Counts a try against the email and this visitor's address; false means they must wait. */
export async function isAttemptAllowed(kind: AttemptKind, email: string): Promise<boolean> {
  return countAttempt(getDb(), { kind, email, address: clientAddress(await headers()), secret: readAuthConfig().secret, now: new Date() });
}
