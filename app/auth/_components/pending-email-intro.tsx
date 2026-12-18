import { redirect } from "next/navigation";
import { maskEmail } from "@/lib/auth/forms";
import { readPendingEmail, type PendingPurpose } from "@/lib/auth/pending-email";
import { getLocale } from "@/lib/i18n/server";

type PendingEmailIntroProps = {
  purpose: PendingPurpose;
  /** Copy with an `{email}` placeholder. */
  template: string;
  /** Where to send someone who reached this screen without starting the flow. */
  startPath: string;
};

/**
 * Says which address the code went to, partly hidden. Reads a cookie, so render it inside
 * <Suspense>. With no pending address there is nothing to confirm, so it sends the visitor
 * back to the screen that starts the flow.
 */
export async function PendingEmailIntro({ purpose, template, startPath }: PendingEmailIntroProps) {
  const [email, locale] = await Promise.all([readPendingEmail(purpose), getLocale()]);
  if (!email) redirect(startPath);
  return <p className="text-lg leading-snug text-muted">{template.replace("{email}", maskEmail(email, locale))}</p>;
}
