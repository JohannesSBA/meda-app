import { timingSafeEqual } from "node:crypto";

/** Shortest CRON_SECRET accepted, so the endpoint can't be guessed open. */
export const MIN_CRON_SECRET_LENGTH = 32;

/**
 * Whether a request may run a scheduled job. Schedulers (Vercel Cron, a GitHub Actions workflow)
 * send `Authorization: Bearer <CRON_SECRET>`. With no secret configured nobody may, so a job is
 * never left open by a missing setting.
 */
export function isCronRequest(request: Request, secret: string | undefined): boolean {
  const expected = secret?.trim() ?? "";
  if (expected.length < MIN_CRON_SECRET_LENGTH) return false;
  const given = request.headers.get("authorization") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${expected}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
