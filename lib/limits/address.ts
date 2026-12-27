/**
 * The network address a request came from. Each proxy adds the address it saw at the end of
 * X-Forwarded-For, so the last one is the one the visitor can't make up.
 */
export function clientAddress(requestHeaders: Headers): string {
  return requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}
