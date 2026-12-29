"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { useLocale } from "@/lib/i18n/locale-context";
import { DEFAULT_MAP_CENTER } from "@/lib/events/new-event";
import type { MapTiles } from "@/lib/maps/tiles";

type Pin = { latitude: string; longitude: string };

/** How far below the screen the map starts to load, so it is there by the time someone reaches it. */
const LOAD_AHEAD = "600px 0px";

/**
 * Picks the venue's position: tap the map, use the phone's location, or type coordinates.
 * Leaflet and the map load only once the map is nearly on screen, so a form that stays closed
 * or a map nobody scrolls to costs nothing. The coordinates are plain inputs, so the form also works without the map.
 */
export function LocationPicker({ tiles, defaultValue, error }: { tiles: MapTiles; defaultValue: Pin; error?: string }) {
  const copy = EVENT_FORM_COPY[useLocale()];
  const [pin, setPin] = useState<Pin>(defaultValue);
  const [status, setStatus] = useState<"idle" | "locating" | "failed">("idle");
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const tileSource = useRef(tiles);
  const initial = useRef(defaultValue);
  // Until the map is there, a found or typed position is where it will open.
  const place = useRef((latitude: number, longitude: number) => {
    initial.current = { latitude: String(latitude), longitude: String(longitude) };
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    const load = () => void import("leaflet").then(draw);
    const observer =
      "IntersectionObserver" in window
        ? new IntersectionObserver(
            ([entry]) => {
              if (!entry.isIntersecting) return;
              observer?.disconnect();
              load();
            },
            { rootMargin: LOAD_AHEAD },
          )
        : null;
    if (observer) observer.observe(element);
    else load();
    function draw(L: typeof import("leaflet")) {
      if (cancelled || !container.current) return;
      const start = toNumbers(initial.current) ?? DEFAULT_MAP_CENTER;
      // The brand colour from app/globals.css, so the pin follows light and dark mode.
      const clay = getComputedStyle(document.documentElement).getPropertyValue("--clay").trim();
      const created = L.map(container.current, { zoomControl: true }).setView([start.latitude, start.longitude], 14);
      L.tileLayer(tileSource.current.url, { attribution: tileSource.current.attribution, maxZoom: tileSource.current.maxZoom, referrerPolicy: tileSource.current.referrerPolicy }).addTo(created);
      // A drawn circle, so no marker image files need bundling.
      const dot = L.circleMarker([start.latitude, start.longitude], { radius: 10, weight: 3, color: clay, fillOpacity: 0.6 });
      place.current = (latitude, longitude) => {
        dot.setLatLng([latitude, longitude]).addTo(created);
        created.panTo([latitude, longitude]);
      };
      if (toNumbers(initial.current)) dot.addTo(created);
      created.on("click", (event) => {
        setPin({ latitude: event.latlng.lat.toFixed(6), longitude: event.latlng.lng.toFixed(6) });
        place.current(event.latlng.lat, event.latlng.lng);
      });
      map.current = created;
    }
    return () => {
      cancelled = true;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
    // Built once; later pins move the marker through `place`.
  }, []);

  function useMyLocation() {
    if (!("geolocation" in navigator)) return setStatus("failed");
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setStatus("idle");
        setPin({ latitude: coords.latitude.toFixed(6), longitude: coords.longitude.toFixed(6) });
        place.current(coords.latitude, coords.longitude);
      },
      () => setStatus("failed"),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function typed(field: keyof Pin, value: string) {
    const next = { ...pin, [field]: value };
    setPin(next);
    const numbers = toNumbers(next);
    if (numbers) place.current(numbers.latitude, numbers.longitude);
  }

  const numbers = toNumbers(pin);
  return (
    <fieldset className="grid gap-3" aria-describedby={error ? "location-error" : "location-hint"}>
      <legend className={`${LABEL} mb-1`}>{copy.fields.location.label}</legend>
      <p id="location-hint" className="text-sm text-muted">
        {copy.fields.location.hint}
      </p>
      <div
        ref={container}
        role="application"
        aria-label={copy.mapLabel}
        className="z-0 h-72 w-full overflow-hidden rounded-lg border border-rule bg-rule/40 md:h-80"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={useMyLocation}
          disabled={status === "locating"}
          className="min-h-11 rounded-full px-4 bg-ink/8 font-semibold text-ink hover:bg-ink/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60"
        >
          {status === "locating" ? copy.locating : copy.useMyLocation}
        </button>
        <p aria-live="polite" className="text-sm text-muted">
          {status === "failed" ? copy.locationFailed : numbers ? copy.pinned(numbers.latitude, numbers.longitude) : copy.notPinned}
        </p>
      </div>
      <details className="text-sm">
        <summary className="tap-area w-fit cursor-pointer rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ink">{copy.coordinates.toggle}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            <span>{copy.coordinates.latitude}</span>
            <input name="latitude" inputMode="decimal" value={pin.latitude} onChange={(event) => typed("latitude", event.target.value)} className={FIELD} />
          </label>
          <label className="grid gap-1">
            <span>{copy.coordinates.longitude}</span>
            <input name="longitude" inputMode="decimal" value={pin.longitude} onChange={(event) => typed("longitude", event.target.value)} className={FIELD} />
          </label>
        </div>
      </details>
      {error ? (
        <p id="location-error" className="text-sm font-medium text-clay">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function toNumbers(pin: Pin): { latitude: number; longitude: number } | null {
  const latitude = Number(pin.latitude);
  const longitude = Number(pin.longitude);
  if (pin.latitude === "" || pin.longitude === "" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}
