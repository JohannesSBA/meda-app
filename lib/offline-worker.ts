/** Path of the page that works without internet, and the parameter with the page someone wanted (MED-91). public/service-worker.js has its own copy of both. */
export const OFFLINE_PATH = "/offline";
export const OFFLINE_FOR_PARAM = "for";

const READY_TIMEOUT_MS = 60_000;

/**
 * Has the service worker (public/service-worker.js) keep the offline page on this phone, so it
 * opens without internet. False when the browser can't, or in development, where a kept page
 * would hide changes.
 */
export async function keepOfflinePage(): Promise<boolean> {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return false;
  try {
    await navigator.serviceWorker.register("/service-worker.js");
    const { active } = await navigator.serviceWorker.ready;
    if (!active) return false;
    return await new Promise<boolean>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = ({ data }) => resolve(data === "kept");
      setTimeout(() => resolve(false), READY_TIMEOUT_MS);
      active.postMessage("keep", [port2]);
    });
  } catch {
    return false;
  }
}
