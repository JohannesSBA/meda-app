import "server-only";
import { after } from "next/server";
import { getDb } from "@/lib/db/client";
import { logger, reportError } from "@/lib/errors";
import { LIMITS, PUBLIC_LIMITS } from "@/lib/limits/rules";
import type { OwnerNotice } from "@/lib/email/owner-email";
import { notifyOwner } from "@/lib/notify-owner";
import { ADMIN_ROUTES } from "@/lib/routes";
import { claimAlert, countRefusals, deleteOldSecurityEvents, findUserIdByEmail, readSecurityReport, releaseAlert, saveSecurityEvent, type SecurityReport } from "@/lib/security-log/queries";
import { SECURITY_LOG_COPY } from "@/lib/security-log/copy";
import { alertAfter, type AccountEventKind, type AnyLimit } from "@/lib/security-log/rules";

/** The account an event is about, by id or else by email, which is only used to look it up. */
type About = { userId?: string; email?: string };

/** After the response, so recording never slows anyone down, or shows by its timing that an email has an account. */
function recordLater(operation: string, about: About, record: (userId: string | null) => Promise<void>): void {
  after(async () => {
    try {
      await record(about.userId ?? (about.email ? await findUserIdByEmail(getDb(), about.email) : null));
    } catch (error) {
      await reportError(error, { operation, userId: about.userId });
    }
  });
}

/** Records that `limit` refused a try, and emails Meda's owner when it refused many within the hour. `times` is for several at once. */
export function recordRefusal(limit: AnyLimit, { times = 1, ...about }: About & { times?: number } = {}): void {
  const now = new Date();
  recordLater("security.record_refusal", about, async (userId) => {
    await saveSecurityEvent(getDb(), { kind: "refused", limit, userId, times, now });
    await alertOnSpike(limit, now);
  });
}

/** Records something that happened to an account. Nothing, when the email has none. */
export function recordAccountEvent(kind: AccountEventKind, about: About): void {
  const now = new Date();
  recordLater("security.record_event", about, async (userId) => {
    if (userId) await saveSecurityEvent(getDb(), { kind, userId, now });
  });
}

async function alertOnSpike(limit: AnyLimit, now: Date): Promise<void> {
  const times = await countRefusals(getDb(), { limit, now });
  if (times < alertAfter(limit) || !(await claimAlert(getDb(), { limit, now }))) return;
  logger.warn("security.many_refusals", { limit, times });
  const sent = await notifyOwner(refusalAlert(limit, times), { logger });
  if (sent === "failed") await releaseAlert(getDb(), { limit, now });
}

function refusalAlert(limit: AnyLimit, times: number): OwnerNotice {
  const name = SECURITY_LOG_COPY.en.limits[limit];
  const rule = limit in LIMITS ? "LIMITS" : limit in PUBLIC_LIMITS ? "PUBLIC_LIMITS" : "";
  return {
    status: "look",
    subject: `Many refused tries: ${name.toLowerCase()}`,
    text: "Someone may be attacking, or the limit may be too low and is turning real people away. You get at most one of these emails an hour for each limit.",
    facts: [
      { label: "Limit", value: name },
      { label: "Refused", value: `${times} tries this hour` },
      { label: "Set in", value: `${rule}.${limit} in lib/limits/rules.ts` },
    ],
    action: { label: "See the last days", path: ADMIN_ROUTES.security },
  };
}

export async function loadSecurityReport(): Promise<SecurityReport> {
  return readSecurityReport(getDb(), new Date());
}

/** Deletes what is older than the privacy page says Meda keeps. */
export async function deleteOldSecurityLog(): Promise<{ deleted: number }> {
  return { deleted: await deleteOldSecurityEvents(getDb(), new Date()) };
}
