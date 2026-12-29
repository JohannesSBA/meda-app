/**
 * Lets the check-in screens and tickets open without internet (MED-91). It keeps one page,
 * /offline, with the scripts and styles that page needs, and answers with it when one of the pages
 * below can't be loaded. Everything else goes straight to the network, as if this wasn't here.
 * What the page shows is in localStorage (lib/tickets/door-store.ts), never in this cache.
 */
const CACHE = "meda-offline-v1";
const OFFLINE_PATH = "/offline";
const COVERED = [/^\/events\/[^/]+\/check-in$/, /^\/partner\/events\/[^/]+\/check-in$/, /^\/tickets\/[^/]+$/];
/** On a phone with one bar a page can take forever. `?wait` in the address (the "Try again" link) waits for it anyway. */
const PAGE_TIMEOUT_MS = 8000;

/** Fetches the offline page and everything it loads. The page goes in last, so a half-kept one is never shown. */
async function keepOfflinePage() {
  const cache = await caches.open(CACHE);
  const page = await fetch(OFFLINE_PATH, { cache: "no-store", credentials: "omit" });
  if (!page.ok) throw new Error(`The offline page answered ${page.status}`);
  const html = await page.clone().text();
  const assets = new Set(html.match(/\/_next\/static\/[\w./~%()[\]-]+/g));
  await Promise.all([...assets].map(async (asset) => (await cache.match(asset)) ?? cache.add(asset)));
  await cache.put(OFFLINE_PATH, page);
  for (const { url } of await cache.keys()) {
    const { pathname } = new URL(url);
    if (pathname !== OFFLINE_PATH && !assets.has(pathname)) await cache.delete(url);
  }
}

const showSaved = (url) => Response.redirect(`${OFFLINE_PATH}?for=${encodeURIComponent(url.pathname)}`);

async function openPage(request, url) {
  if (url.searchParams.has("wait")) return fetch(request);
  try {
    const tooSlow = new Promise((_resolve, reject) => setTimeout(() => reject(new Error("The page took too long")), PAGE_TIMEOUT_MS));
    const page = await Promise.race([fetch(request), tooSlow]);
    // Meda is down, though something in front of it answers.
    return page.status >= 500 && (await caches.match(OFFLINE_PATH)) ? showSaved(url) : page;
  } catch (error) {
    if (!(await caches.match(OFFLINE_PATH))) throw error;
    return showSaved(url);
  }
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("message", (event) => {
  if (event.data !== "keep") return;
  const answer = (text) => event.ports[0]?.postMessage(text);
  event.waitUntil(keepOfflinePage().then(() => answer("kept"), () => answer("failed")));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === OFFLINE_PATH) event.respondWith(caches.match(OFFLINE_PATH).then((kept) => kept ?? fetch(request)));
    else if (COVERED.some((path) => path.test(url.pathname))) event.respondWith(openPage(request, url));
    return;
  }
  // These never change under the same name, so a kept one is always right.
  if (url.pathname.startsWith("/_next/static/")) event.respondWith(caches.match(request).then((kept) => kept ?? fetch(request)));
});
