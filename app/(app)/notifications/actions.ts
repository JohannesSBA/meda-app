"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { markRead } from "@/lib/notifications/queries";

async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

/** Marks the one notification named by the form's `id` as read, then refreshes the page and the bell. */
export const markNotificationReadAction = withErrorReporting(
  (formData: FormData) => ({ operation: "notifications.mark_read", details: { id: formData.get("id") } }),
  async (formData: FormData): Promise<void> => {
    const userId = await requireUserId();
    const id = formData.get("id");
    if (typeof id !== "string") return;
    await markRead(getDb(), { userId, ids: [id], now: new Date() });
    refresh();
  },
);

/** Marks every unread notification as read. */
export const markAllNotificationsReadAction = withErrorReporting(
  { operation: "notifications.mark_all_read" },
  async (): Promise<void> => {
    const userId = await requireUserId();
    await markRead(getDb(), { userId, now: new Date() });
    refresh();
  },
);
