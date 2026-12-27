"use client";

import { useEffect } from "react";
import { doorState, tidyDoor, updateDoor } from "@/lib/tickets/door-store";
import { sendArrivals } from "@/lib/tickets/send-arrivals";

const RETRY_MS = 30_000;

/**
 * Sends the arrivals a phone recorded without internet (MED-91) from whichever screen is open once
 * it's back, so nobody has to return to the check-in screen for it. Shows nothing.
 */
export function ArrivalSender() {
  useEffect(() => {
    const send = () => {
      if (document.visibilityState !== "visible") return;
      // Another tab may have kept arrivals since this one last looked.
      updateDoor();
      if (doorState().unsent.length > 0) void sendArrivals();
    };
    tidyDoor(Date.now());
    send();
    const timer = setInterval(send, RETRY_MS);
    window.addEventListener("online", send);
    document.addEventListener("visibilitychange", send);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", send);
      document.removeEventListener("visibilitychange", send);
    };
  }, []);
  return null;
}
