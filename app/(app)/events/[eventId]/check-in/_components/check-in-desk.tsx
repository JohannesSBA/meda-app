"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { checkInAction, type CheckInState } from "@/app/(app)/events/[eventId]/check-in/actions";
import { ActionButton } from "@/components/ui/action-button";
import { useLocale } from "@/lib/i18n/locale-context";
import { CHECK_IN_COPY, TICKET_COPY } from "@/lib/ticket-copy";
import { canUseCamera, createQrReader, type QrReader } from "@/lib/tickets/qr-reader";

export type DeskGuest = { bookingId: string; name: string | null; spots: number; checkedIn: boolean };

const initialState: CheckInState = { tone: "idle", message: null };
const TONE = { idle: "", ok: "bg-pitch/10 text-ink", warn: "bg-clay/10 text-ink", error: "bg-clay/15 text-clay" } as const;

/**
 * The check-in desk: a camera scanner (lib/tickets/qr-reader.ts: the browser's own QR reader, or
 * jsQR on iPhone and other browsers without one), a box to type a code, and the guest list with a search.
 */
export function CheckInDesk({ eventId, guests }: { eventId: string; guests: DeskGuest[] }) {
  const locale = useLocale();
  const copy = CHECK_IN_COPY[locale];
  const { cameraBlocked, noReader } = copy;
  const [state, action, pending] = useActionState(checkInAction, initialState);
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const codeForm = useRef<HTMLFormElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? guests.filter((guest) => (guest.name ?? "").toLowerCase().includes(words)) : guests;
  }, [guests, query]);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let reader: QrReader | undefined;

    const look = async () => {
      if (stopped || !video.current || !reader) return;
      // A frame that can't be read (the video is still starting) is just "no code yet".
      const found = await reader.read(video.current).catch(() => null);
      if (stopped) return;
      if (found && codeInput.current && codeForm.current) {
        codeInput.current.value = found;
        codeForm.current.requestSubmit();
        // Give the host a moment to read the result before the next scan.
        timer = setTimeout(look, 1500);
        return;
      }
      timer = setTimeout(look, 250);
    };

    // Fetch the reader (jsQR downloads only where it's needed) while the browser asks for the camera.
    const loading = createQrReader();
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (media) => {
        stream = media;
        if (stopped || !video.current) {
          // Scanning stopped while the browser was asking for the camera: let it go again.
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = media;
        await video.current.play();
        try {
          reader = await loading;
        } catch {
          // The reader didn't load (offline, say): typing the code still works.
          if (!stopped) {
            setCameraProblem(noReader);
            setScanning(false);
          }
          return;
        }
        void look();
      })
      .catch(() => {
        if (stopped) return;
        setCameraProblem(cameraBlocked);
        setScanning(false);
      });
    // Never leave a failed download unhandled when the camera was refused first.
    loading.catch(() => {});

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [scanning, cameraBlocked, noReader]);

  return (
    <div className="grid gap-6">
      {state.message ? (
        <p role="status" className={`rounded-lg px-4 py-3 text-lg font-medium ${TONE[state.tone]}`}>
          {state.message}
        </p>
      ) : null}

      <section aria-label={copy.scan} className="grid gap-3">
        <ActionButton
          variant={scanning ? "quiet" : "primary"}
          className="justify-self-start"
          onClick={() => {
            if (!scanning && !canUseCamera()) return setCameraProblem(copy.noCamera);
            setCameraProblem(null);
            setScanning((on) => !on);
          }}
        >
          {scanning ? copy.stopScan : copy.scan}
        </ActionButton>
        {scanning ? (
          <div className="grid gap-2">
            <video ref={video} muted playsInline className="aspect-square w-full max-w-sm rounded-lg bg-ink object-cover" />
            <p className="text-base text-muted">{copy.scanning}</p>
          </div>
        ) : null}
        {cameraProblem ? <p className="text-base text-muted">{cameraProblem}</p> : null}

        <form ref={codeForm} action={action} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="eventId" value={eventId} />
          <div className="grid flex-1 gap-1">
            <label htmlFor="ticket-code" className="text-base font-medium">
              {copy.codeLabel}
            </label>
            <input
              id="ticket-code"
              ref={codeInput}
              name="code"
              required
              autoComplete="off"
              spellCheck={false}
              aria-describedby="code-hint"
              className="min-h-12 rounded-lg border border-rule bg-paper px-3 font-mono text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            <span id="code-hint" className="text-sm text-muted">
              {copy.codeHint}
            </span>
          </div>
          <ActionButton type="submit" disabled={pending} className="mb-6">
            {copy.checkCode}
          </ActionButton>
        </form>
      </section>

      <section aria-labelledby="guests-title" className="grid gap-3">
        <h2 id="guests-title" className="text-xl font-semibold">
          {copy.search}
        </h2>
        <input
          type="search"
          aria-label={copy.searchHint}
          placeholder={copy.searchHint}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-h-12 rounded-lg border border-rule bg-paper px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        />
        {guests.length === 0 ? <p className="text-base text-muted">{copy.noGuests}</p> : null}
        {guests.length > 0 && shown.length === 0 ? <p className="text-base text-muted">{copy.noMatch}</p> : null}
        <ul className="grid divide-y divide-rule border-y border-rule">
          {shown.map((guest) => (
            <li key={guest.bookingId} className="flex items-center justify-between gap-3 py-3">
              <span className="grid">
                <span className="text-lg font-medium">{guest.name ?? copy.unknownName}</span>
                <span className="text-base text-muted tabular-nums">{TICKET_COPY[locale].spots(guest.spots)}</span>
              </span>
              {guest.checkedIn ? (
                <span className="text-base font-medium text-pitch">{copy.checkedIn}</span>
              ) : (
                <form action={action}>
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="bookingId" value={guest.bookingId} />
                  <ActionButton type="submit" variant="quiet" disabled={pending} aria-label={`${copy.checkIn} ${guest.name ?? copy.unknownName}`}>
                    {copy.checkIn}
                  </ActionButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
