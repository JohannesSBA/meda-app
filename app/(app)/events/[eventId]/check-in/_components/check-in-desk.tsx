"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { DoorStatus, type Keeping } from "@/app/(app)/events/[eventId]/check-in/_components/door-status";
import { TicketScanner } from "@/app/(app)/events/[eventId]/check-in/_components/ticket-scanner";
import { ActionButton } from "@/components/ui/action-button";
import { useToast } from "@/components/ui/toaster";
import { formatTime } from "@/lib/format";
import { useLocale } from "@/lib/i18n/locale-context";
import { DOOR_COPY } from "@/lib/offline-copy";
import { CHECK_IN_COPY, TICKET_COPY } from "@/lib/ticket-copy";
import type { Arrival, ArrivalAnswer } from "@/lib/tickets/arrivals";
import { doorState, keepArrival, markOnList, updateDoor, useDoorState } from "@/lib/tickets/door-store";
import { decideAtDoor, hashTicketCode, withArrivals, type DoorGuest, type UnsentArrival } from "@/lib/tickets/offline";
import type { QrReader } from "@/lib/tickets/qr-reader";
import { checkInCounts, splitTicketCode } from "@/lib/tickets/rules";
import { postArrivals, sendArrivals } from "@/lib/tickets/send-arrivals";

/** How long a guest at the door waits for Meda before the phone decides by itself. */
const LIVE_TIMEOUT_MS = 5_000;
/** How often a phone without internet looks if it's back. */
const RETRY_MS = 15_000;

/** The event being checked in. `endsAt` is in milliseconds, `savedAt` is when `guests` was read from Meda. */
export type DeskEvent = { eventId: string; path: string; endsAt: number; savedAt: string };

/**
 * The check-in desk: a camera scanner, a box to type a code, and the guest list with a search. With
 * internet Meda decides on each ticket. Without, the phone decides from the list it has and keeps
 * the arrivals until they can be sent (MED-91). The live screen and the offline page both show it.
 */
export function CheckInDesk({
  event,
  guests,
  keeping,
  createReader,
  onChange,
}: {
  event: DeskEvent;
  guests: DoorGuest[];
  keeping: Keeping;
  createReader: () => Promise<QrReader>;
  /** Called when Meda recorded something, so the list can be read again. */
  onChange?: () => void;
}) {
  const locale = useLocale();
  const copy = CHECK_IN_COPY[locale];
  const doorCopy = DOOR_COPY[locale];
  const show = useToast();
  const door = useDoorState();
  const { eventId, endsAt } = event;
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  /** A ticket the phone can't confirm, while staff decide. */
  const [unsure, setUnsure] = useState<UnsentArrival | null>(null);
  /** Who came in on this screen, by booking, until `guests` says so too. */
  const [justIn, setJustIn] = useState<ReadonlyMap<string, string>>(new Map());
  const codeInput = useRef<HTMLInputElement>(null);

  const unsentHere = useMemo(() => door.unsent.filter((arrival) => arrival.eventId === eventId), [door.unsent, eventId]);
  const current = useMemo(() => {
    const unsentAt = unsentHere.flatMap(({ ticket, at }) => ("bookingId" in ticket ? [[ticket.bookingId, new Date(at).toISOString()] as const] : []));
    return withArrivals(guests, new Map([...justIn, ...unsentAt]));
  }, [guests, justIn, unsentHere]);
  const { arrived, booked } = checkInCounts(current);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? current.filter((guest) => (guest.name ?? "").toLowerCase().includes(words)) : current;
  }, [current, query]);

  // Arrivals that left the queue were sent, so Meda's list has changed.
  const lastUnsent = useRef(unsentHere.length);
  const changed = useEffectEvent(() => onChange?.());
  useEffect(() => {
    if (unsentHere.length < lastUnsent.current) changed();
    lastUnsent.current = unsentHere.length;
  }, [unsentHere.length]);

  useEffect(() => {
    const wentOffline = () => updateDoor({ canReach: false });
    const cameBack = () => void sendArrivals(eventId);
    window.addEventListener("offline", wentOffline);
    window.addEventListener("online", cameBack);
    const timer = door.canReach ? undefined : setInterval(cameBack, RETRY_MS);
    return () => {
      window.removeEventListener("offline", wentOffline);
      window.removeEventListener("online", cameBack);
      clearInterval(timer);
    };
  }, [eventId, door.canReach]);

  const noteIn = (bookingId: string, at: string) => {
    const arrivedAt = new Map([[bookingId, at]]);
    setJustIn((before) => new Map([...before, ...arrivedAt]));
    markOnList(eventId, arrivedAt);
  };

  const showAlready = (name: string | null, at: string) => show({ kind: "info", text: copy.already(name, formatTime(at, locale)) });

  const showAnswer = (answer: ArrivalAnswer, ticket: Arrival["ticket"], at: string) => {
    if (!answer.ok) return show({ kind: "error", text: copy.refusals[answer.reason] });
    const bookingId = "bookingId" in ticket ? ticket.bookingId : splitTicketCode(ticket.code)?.bookingId;
    if (bookingId) noteIn(bookingId, answer.alreadyAt ?? at);
    if (answer.alreadyAt) showAlready(answer.name, answer.alreadyAt);
    else show({ kind: "success", text: copy.welcome(answer.name, answer.spots) });
  };

  /** Lets someone in now and tells Meda later. */
  const letIn = (arrival: UnsentArrival, welcome: string) => {
    if (!keepArrival(arrival)) return show({ kind: "error", text: doorCopy.notSaved });
    if ("bookingId" in arrival.ticket) noteIn(arrival.ticket.bookingId, new Date(arrival.at).toISOString());
    show({ kind: "success", text: welcome });
  };

  const decideHere = async (arrival: UnsentArrival) => {
    const { ticket } = arrival;
    const letInBefore = doorState().unsent.filter((one) => one.eventId === eventId);
    const decision = decideAtDoor("code" in ticket ? { ...ticket, hash: await hashTicketCode(ticket.code) } : ticket, { guests: current, letIn: letInBefore });
    if (decision.kind === "bad") return show({ kind: "error", text: copy.refusals["bad-code"] });
    if (decision.kind === "already") return showAlready(decision.name, decision.at);
    if (decision.kind === "unsure") return setUnsure(arrival);
    const { bookingId, name, spots } = decision.guest;
    letIn({ ...arrival, ticket: { bookingId } }, copy.welcome(name, spots));
  };

  const checkIn = async (ticket: Arrival["ticket"]) => {
    if (busy || unsure) return;
    const arrival: UnsentArrival = { id: crypto.randomUUID(), eventId, at: Date.now(), endsAt, ticket };
    setBusy(true);
    try {
      // Asked first: a phone that knows it's offline doesn't make each guest wait to find out again.
      if (door.canReach) {
        const result = await postArrivals(eventId, [{ id: arrival.id, ticket, agoMs: 0, admitted: false }], LIVE_TIMEOUT_MS);
        if (result.kind === "answered") {
          result.answers.forEach((answer) => showAnswer(answer, ticket, new Date(arrival.at).toISOString()));
          onChange?.();
          return;
        }
        if (result.kind === "signed-out") return show({ kind: "error", text: doorCopy.signedOut });
        if (result.kind === "refused") return show({ kind: "error", text: result.message ?? copy.refusals["not-host"] });
      }
      // The server refuses an admin viewing Meda as the host. Without it, this has to.
      if (keeping === "viewing") return show({ kind: "error", text: doorCopy.viewing });
      await decideHere(arrival);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <p className="font-title text-3xl tabular-nums" aria-live="polite">
        {copy.counter(arrived, booked)}
      </p>
      <DoorStatus eventId={eventId} path={event.path} savedAt={event.savedAt} keeping={keeping} door={door} />

      <section aria-label={copy.scan} className="grid gap-3">
        <TicketScanner createReader={createReader} onCode={(code) => void checkIn({ code })} />

        {unsure ? (
          <div role="alert" className="grid gap-3 rounded-lg p-4 ring-2 ring-clay">
            <p className="text-xl font-semibold">{doorCopy.unsureTitle}</p>
            <p className="text-base">{doorCopy.unsureBody(formatTime(event.savedAt, locale))}</p>
            <div className="flex flex-wrap gap-3">
              <ActionButton
                onClick={() => {
                  letIn(unsure, doorCopy.letInUnsure);
                  setUnsure(null);
                }}
              >
                {doorCopy.letIn}
              </ActionButton>
              <ActionButton variant="quiet" onClick={() => setUnsure(null)}>
                {doorCopy.turnAway}
              </ActionButton>
            </div>
          </div>
        ) : null}

        <form
          onSubmit={(submitted) => {
            submitted.preventDefault();
            const code = codeInput.current?.value.trim();
            if (!code) return;
            void checkIn({ code });
            submitted.currentTarget.reset();
          }}
          className="flex flex-wrap items-end gap-3"
        >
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
          <ActionButton type="submit" disabled={busy || unsure !== null} className="mb-6">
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
          onChange={(typed) => setQuery(typed.target.value)}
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
              {guest.checkedInAt ? (
                <span className="text-base font-medium text-pitch">{copy.checkedIn}</span>
              ) : (
                <ActionButton
                  variant="quiet"
                  disabled={busy || unsure !== null}
                  aria-label={`${copy.checkIn} ${guest.name ?? copy.unknownName}`}
                  onClick={() => void checkIn({ bookingId: guest.bookingId })}
                >
                  {copy.checkIn}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
