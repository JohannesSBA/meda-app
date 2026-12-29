"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { SIGN_IN_PATH, signInPathFor } from "@/lib/auth/return-path";
import { formatTime } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { DOOR_COPY } from "@/lib/offline-copy";
import type { DoorState } from "@/lib/tickets/door-store";
import { sendArrivals } from "@/lib/tickets/send-arrivals";

/**
 * Whether this device can check people in without internet: `saving` until it knows, `no` when it
 * can only until the page closes, `viewing` when it may not because an admin views Meda as the host.
 */
export type Keeping = "saving" | "ready" | "no" | "viewing";

/** Says whether there's internet, whether this phone can do without, and how many arrivals it still has to send. */
export function DoorStatus({ eventId, path, savedAt, keeping, door }: { eventId: string; path: string; savedAt: string; keeping: Keeping; door: DoorState }) {
  const locale = useLocale();
  const copy = DOOR_COPY[locale];
  const [sending, setSending] = useState(false);
  const time = formatTime(savedAt, locale);
  const unsent = door.unsent.filter((arrival) => arrival.eventId === eventId).length;

  const sendNow = async () => {
    setSending(true);
    await sendArrivals(eventId);
    setSending(false);
  };

  return (
    <section aria-label={copy.statusLabel} className={["grid gap-3 rounded-lg p-4 text-base", door.canReach ? "ring-1 ring-rule" : "bg-clay/10"].join(" ")}>
      <div role="status" className="grid gap-1">
        {door.canReach ? (
          <p className="text-muted">{keeping === "ready" ? copy.ready(time) : keeping === "saving" ? copy.saving : keeping === "viewing" ? copy.viewing : copy.notKept}</p>
        ) : (
          <>
            <p className="font-semibold">{copy.offlineTitle}</p>
            <p>{keeping === "ready" ? copy.offlineBody(time) : keeping === "viewing" ? copy.viewing : copy.offlineNotKept}</p>
          </>
        )}
        {door.trouble === "signed-out" ? (
          <p>
            {copy.signedOut}{" "}
            {/* A plain link: this also shows on the offline page, which has no router state worth keeping. */}
            <a href={signInPathFor(SIGN_IN_PATH, path)} className="font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink">
              {copy.signIn}
            </a>
          </p>
        ) : null}
        {door.trouble === "refused" && unsent > 0 ? <p>{copy.refused}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={unsent > 0 ? "font-semibold tabular-nums" : "text-muted"}>{unsent > 0 ? copy.unsent(unsent) : copy.allSent}</p>
        {unsent > 0 ? (
          <ActionButton variant="quiet" disabled={sending} onClick={sendNow}>
            {copy.sendNow}
          </ActionButton>
        ) : null}
      </div>
    </section>
  );
}
