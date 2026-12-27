"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { keepOfflinePage } from "@/lib/offline-worker";
import { OFFLINE_COPY } from "@/lib/offline-copy";
import { saveTicket } from "@/lib/tickets/door-store";
import type { SavedTicket } from "@/lib/tickets/offline";

/** Keeps the ticket on this phone, so it opens at a door without internet (MED-91), and says so once it does. */
export function KeepTicket({ saved }: { saved: SavedTicket }) {
  const [isKept, setIsKept] = useState(false);
  const keep = useEffectEvent(async () => saveTicket(saved) && (await keepOfflinePage()));
  useEffect(() => {
    void keep().then(setIsKept);
  }, []);
  return isKept ? <p className="text-base text-muted">{OFFLINE_COPY[saved.locale].ticketSaved}</p> : null;
}
