"use client";
import { Activity, createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isFeatureKey, parseClientFlags, type ClientFlags } from "@/lib/feature-flags/rules";

/** `flags` may be shown now. `held` was confirmed before the check that is running, and stays hidden until it ends. */
type FlagView = { flags: ClientFlags; held: ClientFlags };
type Snapshot = FlagView & { location: string };

const FlagsContext = createContext<FlagView>({ flags: {}, held: {} });
export const FLAGS_CHANGED_EVENT = "meda:feature-flags-changed";

/** While a check runs nothing is confirmed; remember what was, even if one check replaces another. */
function whileChecking({ flags, held }: FlagView): FlagView {
  return { flags: {}, held: { ...held, ...flags } };
}

/** Per-provider store. Request generations prevent older responses from restoring stale enabled flags. */
function createStore(initial: ClientFlags, location: string) {
  const serverSnapshot: Snapshot = { flags: initial, held: {}, location };
  let snapshot = serverSnapshot;
  const listeners = new Set<() => void>();
  let controller: AbortController | undefined;
  let generation = 0;
  // The server read the initial flags for this very render, so they need no second check.
  let checked = true;
  const publish = (next: Snapshot) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    isCurrent: (at: string) => checked && snapshot.location === at,
    cancel() { generation++; checked = false; controller?.abort(); },
    async refresh(at: string) {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      checked = true;
      const current = ++generation;
      publish({ ...whileChecking(snapshot), location: at });
      let flags: ClientFlags = {};
      try {
        const response = await fetch("/api/feature-flags", { signal: request.signal, cache: "no-store", credentials: "same-origin" });
        if (response.ok) flags = parseClientFlags(await response.json());
      } catch {
        // Offline or aborted: every gate stays closed; backend guards decide anyway.
      }
      if (current === generation && !request.signal.aborted) publish({ flags, held: {}, location: at });
    },
  };
}

export function FeatureFlagsProvider({ initialFlags, children }: { initialFlags: ClientFlags; children: ReactNode }) {
  const pathname = usePathname();
  // Filters, tabs and pages change only the query, and count as navigation too.
  const location = `${pathname}?${useSearchParams()}`;
  const [store] = useState(() => createStore(initialFlags, location));
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => {
    const refresh = () => { void store.refresh(location); };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    // Not on first load: changing this context while the page is still streaming makes React throw
    // away the server's HTML and render it again, leaving parts of the screen in the page twice.
    if (!store.isCurrent(location)) refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener(FLAGS_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      store.cancel();
      window.removeEventListener("focus", refresh);
      window.removeEventListener(FLAGS_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [location, store]);
  const view = useMemo(() => (snapshot.location === location ? snapshot : whileChecking(snapshot)), [snapshot, location]);
  return <FlagsContext value={view}>{children}</FlagsContext>;
}

export function useFeature(key: string): boolean {
  const { flags } = useContext(FlagsContext);
  return isFeatureKey(key) && flags[key] === true;
}

/**
 * Shows `children` only while the feature is confirmed on. During a recheck they are hidden but stay
 * mounted, so coming back to the tab doesn't empty a half-filled form; `fallback` waits for the answer.
 */
export function FeatureGate({ feature, children, fallback = null }: { feature: string; children: ReactNode; fallback?: ReactNode }) {
  const enabled = useFeature(feature);
  const { held } = useContext(FlagsContext);
  const rechecking = !enabled && isFeatureKey(feature) && held[feature] === true;
  if (!enabled && !rechecking) return fallback;
  return <Activity mode={enabled ? "visible" : "hidden"}>{children}</Activity>;
}
