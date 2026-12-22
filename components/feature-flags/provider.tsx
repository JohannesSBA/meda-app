"use client";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isFeatureKey, parseClientFlags, type ClientFlags } from "@/lib/feature-flags/rules";

const FlagsContext = createContext<ClientFlags>({});
export const FLAGS_CHANGED_EVENT = "meda:feature-flags-changed";

/** Per-provider store. Request generations prevent older responses from restoring stale enabled flags. */
function createStore(initial: ClientFlags, path: string) {
  const serverSnapshot = { flags: initial, path };
  let snapshot = serverSnapshot;
  const listeners = new Set<() => void>();
  let controller: AbortController | undefined;
  let generation = 0;
  const publish = (flags: ClientFlags, nextPath: string) => {
    snapshot = { flags, path: nextPath };
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    cancel() { generation++; controller?.abort(); },
    async refresh(nextPath: string) {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const current = ++generation;
      publish({}, nextPath);
      try {
        const response = await fetch("/api/feature-flags", { signal: request.signal, cache: "no-store", credentials: "same-origin" });
        const flags = response.ok ? parseClientFlags(await response.json()) : {};
        if (current === generation && !request.signal.aborted) publish(flags, nextPath);
      } catch {
        if (current === generation && !request.signal.aborted) publish({}, nextPath);
      }
    },
  };
}

export function FeatureFlagsProvider({ initialFlags, children }: { initialFlags: ClientFlags; children: ReactNode }) {
  const pathname = usePathname();
  const [store] = useState(() => createStore(initialFlags, pathname));
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => {
    const refresh = () => { void store.refresh(pathname); };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener(FLAGS_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      store.cancel();
      window.removeEventListener("focus", refresh);
      window.removeEventListener(FLAGS_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [pathname, store]);
  return <FlagsContext value={snapshot.path === pathname ? snapshot.flags : {}}>{children}</FlagsContext>;
}

export function useFeature(key: string): boolean {
  const flags = useContext(FlagsContext);
  return isFeatureKey(key) && flags[key] === true;
}

export function FeatureGate({ feature, children, fallback = null }: { feature: string; children: ReactNode; fallback?: ReactNode }) {
  return useFeature(feature) ? children : fallback;
}
