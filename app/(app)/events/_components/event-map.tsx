"use client";

import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import type { MapPin } from "@/lib/events/map-pins";
import { DEFAULT_MAP_CENTER } from "@/lib/events/new-event";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTime } from "@/lib/format";
import { formatBounds, MAX_BOUNDS_SPAN_DEGREES } from "@/lib/maps/bounds";
import type { MapTiles } from "@/lib/maps/tiles";
import { useLocale } from "@/lib/i18n/locale-context";
import type { Locale } from "@/lib/i18n/locales";

const IN_AREA_URL = "/api/events/in-area";
/** Wait this long after the map stops moving before asking for its events. */
const MOVE_SETTLE_MS = 300;

type Status = { kind: "loading" } | { kind: "ready"; shown: number; truncated: boolean } | { kind: "failed" } | { kind: "too-wide" };

/** The card a pin opens. Built with DOM text nodes, never HTML strings, so event text can't inject markup. */
function pinCard(pin: MapPin, locale: Locale): HTMLElement {
  const copy = EVENT_SEARCH_COPY[locale].map;
  const card = document.createElement("div");
  card.className = "grid gap-1 font-sans text-sm text-ink";
  const add = (tag: string, text: string, className = "") => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    card.append(element);
    return element;
  };
  add("strong", pin.title, "text-base leading-snug");
  add("span", `${formatShortDate(pin.startsAt, locale)}, ${formatTime(pin.startsAt, locale)} ${ADDIS_ABABA_ZONE_LABEL}`);
  add("span", `${pin.venue}, ${pin.area}`, "text-muted");
  add("span", `${formatEtb(pin.priceSantim, locale)} · ${copy.spotsLeft(pin.spotsLeft)}`, "font-medium");
  const link = add("a", copy.open, "mt-1 font-semibold text-ink underline decoration-ink/40 underline-offset-4 hover:decoration-ink") as HTMLAnchorElement;
  link.href = pin.href;
  return card;
}

/**
 * Upcoming events as pins on a map (issue #28). Loads only what's inside the visible area, again
 * each time the map settles after moving or the filters change (`filterQuery`, the browse filters
 * as URL params, issue #63), and cancels a request the next one makes stale.
 */
export function EventMap({ tiles, filterQuery = "" }: { tiles: MapTiles; filterQuery?: string }) {
  const locale = useLocale();
  const copy = EVENT_SEARCH_COPY[locale].map;
  // Pin cards read the language when they open, so switching language keeps the map where it is.
  const cardLocale = useRef(locale);
  useEffect(() => {
    cardLocale.current = locale;
  }, [locale]);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const tileSource = useRef(tiles);
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [locating, setLocating] = useState<"idle" | "locating" | "failed">("idle");
  // Read when loading, so new filters reload the pins without rebuilding the map or moving it.
  const filters = useRef(filterQuery);
  const reload = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (filters.current === filterQuery) return;
    filters.current = filterQuery;
    reload.current?.();
  }, [filterQuery]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;

    import("leaflet").then((L) => {
      if (cancelled || !container.current) return;
      const created = L.map(container.current).setView([DEFAULT_MAP_CENTER.latitude, DEFAULT_MAP_CENTER.longitude], 13);
      L.tileLayer(tileSource.current.url, { attribution: tileSource.current.attribution, maxZoom: tileSource.current.maxZoom, referrerPolicy: tileSource.current.referrerPolicy }).addTo(created);
      const pins: LayerGroup = L.layerGroup().addTo(created);
      const pinIcon = (fill: string) =>
        L.divIcon({ className: `rounded-full border-2 border-paper shadow-md ${fill}`, iconSize: [20, 20], iconAnchor: [10, 10], popupAnchor: [0, -10] });
      const openIcon = pinIcon("bg-clay");
      const fullIcon = pinIcon("bg-muted");

      // Markers by event id, so a reload keeps the ones still in view (and any open popup) in place.
      const markers = new Map<string, Marker>();

      const load = async () => {
        const area = created.getBounds();
        const bounds = { south: area.getSouth(), west: area.getWest(), north: area.getNorth(), east: area.getEast() };
        // Whatever happens next, an older request is stale and must not draw its pins.
        request?.abort();
        if (bounds.north - bounds.south > MAX_BOUNDS_SPAN_DEGREES || bounds.east - bounds.west > MAX_BOUNDS_SPAN_DEGREES) {
          pins.clearLayers();
          markers.clear();
          return setStatus({ kind: "too-wide" });
        }
        request = new AbortController();
        setStatus({ kind: "loading" });
        try {
          const response = await fetch(`${IN_AREA_URL}?bbox=${formatBounds(bounds)}${filters.current ? `&${filters.current}` : ""}`, { signal: request.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const body = (await response.json()) as { events: MapPin[]; truncated: boolean };
          const current = new Set(body.events.map((pin) => pin.id));
          for (const [id, marker] of markers) {
            // An open popup's pin stays even when its event is no longer returned, so the card the person is reading doesn't vanish.
            if (!current.has(id) && !marker.isPopupOpen()) {
              pins.removeLayer(marker);
              markers.delete(id);
            }
          }
          for (const pin of body.events) {
            const existing = markers.get(pin.id);
            if (existing) {
              existing.setIcon(pin.spotsLeft > 0 ? openIcon : fullIcon);
              // Rebinding keeps the card a function, so it is built in the language of the moment it opens.
              if (!existing.isPopupOpen()) existing.bindPopup(() => pinCard(pin, cardLocale.current));
              continue;
            }
            // A focusable marker named after the event, so pins work by keyboard and screen reader too.
            const marker = L.marker([pin.latitude, pin.longitude], {
              icon: pin.spotsLeft > 0 ? openIcon : fullIcon,
              title: pin.title,
              alt: pin.title,
              keyboard: true,
            })
              .bindPopup(() => pinCard(pin, cardLocale.current))
              .addTo(pins);
            markers.set(pin.id, marker);
          }
          setStatus({ kind: "ready", shown: body.events.length, truncated: body.truncated });
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setStatus({ kind: "failed" });
        }
      };

      created.on("moveend", () => {
        clearTimeout(timer);
        timer = setTimeout(load, MOVE_SETTLE_MS);
      });
      map.current = created;
      reload.current = () => void load();
      void load();
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      request?.abort();
      map.current?.remove();
      map.current = null;
      reload.current = null;
    };
  }, []);

  function nearMe() {
    if (!("geolocation" in navigator)) return setLocating("failed");
    setLocating("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating("idle");
        map.current?.setView([coords.latitude, coords.longitude], 14);
      },
      () => setLocating("failed"),
      { timeout: 10_000 },
    );
  }

  const message =
    locating === "failed"
      ? copy.locationFailed
      : status.kind === "loading"
        ? copy.loading
        : status.kind === "failed"
          ? copy.failed
          : status.kind === "too-wide"
            ? copy.tooWide
            : copy.count(status.shown, status.truncated);

  return (
    <section aria-labelledby="map-title" className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 id="map-title" className="font-title text-4xl md:text-5xl">
            {copy.title}
          </h1>
          <p className="text-base text-muted">{copy.hint}</p>
        </div>
        <button
          type="button"
          onClick={nearMe}
          disabled={locating === "locating"}
          className="min-h-11 rounded-full px-4 bg-ink/8 font-semibold text-ink hover:bg-ink/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60"
        >
          {locating === "locating" ? copy.locating : copy.nearMe}
        </button>
      </div>
      <div
        ref={container}
        role="application"
        aria-label={copy.label}
        className="z-0 h-[65dvh] min-h-80 w-full overflow-hidden rounded-lg border border-rule bg-rule/40"
      />
      <p aria-live="polite" className="text-base text-muted">
        {message}
      </p>
    </section>
  );
}
