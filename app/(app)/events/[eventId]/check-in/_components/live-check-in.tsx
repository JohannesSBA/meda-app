"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { CheckInDesk, type DeskEvent } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-desk";
import type { Keeping } from "@/app/(app)/events/[eventId]/check-in/_components/door-status";
import { useLocale } from "@/lib/i18n/locale-context";
import { keepOfflinePage } from "@/lib/offline-worker";
import { doorState, saveList } from "@/lib/tickets/door-store";
import type { DoorGuest } from "@/lib/tickets/offline";
import { createQrReader } from "@/lib/tickets/qr-reader";
import { sendArrivals } from "@/lib/tickets/send-arrivals";

/** Often enough that a phone losing its internet knows about nearly every booking. */
const REFRESH_MS = 60_000;

/**
 * The check-in desk with the list Meda has now. It keeps a copy on the phone for when the internet
 * goes (MED-91), and reads the list again every minute. `owner` is whose account this is, or null
 * while an admin views Meda as them: then nothing is kept.
 */
export function LiveCheckIn({ event, title, guests, owner }: { event: DeskEvent; title: string; guests: DoorGuest[]; owner: string | null }) {
  const locale = useLocale();
  const router = useRouter();
  const [isPageKept, setIsPageKept] = useState<boolean | null>(null);
  const [isListKept, setIsListKept] = useState(true);

  useEffect(() => {
    if (!owner) return;
    void keepOfflinePage().then(setIsPageKept);
    // Has jsQR ready where it's needed, since it can't be downloaded at a door without internet.
    createQrReader().catch(() => {});
  }, [owner]);

  const { eventId, path, endsAt, savedAt } = event;
  const save = useEffectEvent(() => (owner ? saveList({ owner, locale, eventId, path, title, endsAt, savedAt: Date.parse(savedAt), guests }) : false));
  // `savedAt` is new each time Meda sends the list.
  useEffect(() => {
    let isCurrent = true;
    void Promise.resolve(save()).then((isKept) => isCurrent && setIsListKept(isKept));
    return () => {
      isCurrent = false;
    };
  }, [savedAt]);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      // Asks first: Next answers a refresh it can't finish by loading the whole page again.
      await sendArrivals(eventId);
      if (doorState().canReach) router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [eventId, router]);

  const keeping: Keeping = !owner ? "viewing" : isPageKept === null ? "saving" : isPageKept && isListKept ? "ready" : "no";
  return <CheckInDesk event={event} guests={guests} keeping={keeping} createReader={createQrReader} onChange={() => router.refresh()} />;
}
