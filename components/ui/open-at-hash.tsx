"use client";

import { useEffect } from "react";

/** Opens the folded section a link points at ("/settings#settings-payouts-title"), since a browser only scrolls to its closed line. */
export function OpenAtHash() {
  useEffect(() => {
    function open() {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      const section = target?.closest("details") ?? target?.querySelector("details");
      if (!target || !section) return;
      section.open = true;
      target.scrollIntoView();
    }
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
