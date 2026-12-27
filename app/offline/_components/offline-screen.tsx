"use client";

import jsQR from "jsqr";
import { useEffect, useState, type ReactNode } from "react";
import { CheckInDesk } from "@/app/(app)/events/[eventId]/check-in/_components/check-in-desk";
import { ArrivalSender } from "@/app/_components/arrival-sender";
import { TicketCard } from "@/components/tickets/ticket-card";
import { actionClassName } from "@/components/ui/action-styles";
import { Toaster } from "@/components/ui/toaster";
import { safeReturnPath } from "@/lib/auth/return-path";
import { formatShortDate, formatTime } from "@/lib/format";
import { LocaleProvider } from "@/lib/i18n/locale-context";
import { LOCALE_TAGS, localeFromAcceptLanguage, type Locale } from "@/lib/i18n/locales";
import { DOOR_COPY, OFFLINE_COPY } from "@/lib/offline-copy";
import { OFFLINE_FOR_PARAM, OFFLINE_PATH } from "@/lib/offline-worker";
import { ticketPath } from "@/lib/routes";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";
import { readLists, readTickets, tidyDoor, updateDoor, useDoorState } from "@/lib/tickets/door-store";
import type { SavedList, SavedTicket } from "@/lib/tickets/offline";
import { createQrReader } from "@/lib/tickets/qr-reader";
import { sendArrivals } from "@/lib/tickets/send-arrivals";

/** `wanted` is the page someone tried to open, or null when they came here by themselves. */
type SavedHere = { wanted: string | null; lists: SavedList[]; tickets: SavedTicket[]; locale: Locale };

const LINK = "rounded-sm font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const createReader = () => createQrReader(async () => jsQR);

/** Plain links on this page load the page anew, which is how the service worker gets to answer. */
const savedPath = (path: string) => `${OFFLINE_PATH}?${new URLSearchParams({ [OFFLINE_FOR_PARAM]: path })}`;
/** The real page, however long it takes: the service worker doesn't give up on an address with `wait`. */
const livePath = (path: string) => `${path}?wait`;

function readSaved(): SavedHere {
  tidyDoor(Date.now());
  const lists = readLists();
  const tickets = readTickets();
  const wanted = safeReturnPath(new URLSearchParams(window.location.search).get(OFFLINE_FOR_PARAM));
  // The language cookie can't be read here, so go by the one the lists and tickets were saved in.
  const locale = (lists[0] ?? tickets[0])?.locale ?? localeFromAcceptLanguage(navigator.languages.join(","));
  return { wanted, lists, tickets, locale };
}

/** The wanted guest list or ticket as this device saved it, or everything it saved. */
export function OfflineScreen() {
  const [saved, setSaved] = useState<SavedHere | null>(null);
  useEffect(() => {
    // Until Meda answers. The saved data is only here, not on the server, so it is read once mounted.
    updateDoor({ canReach: false });
    void Promise.resolve().then(() => setSaved(readSaved()));
  }, []);

  if (!saved) {
    return (
      <div role="status" aria-label={OFFLINE_COPY.en.loading} className="grid gap-3">
        <span className="h-10 w-2/3 animate-pulse rounded-md bg-rule motion-reduce:animate-none" />
        <span className="h-48 animate-pulse rounded-lg bg-rule/60 motion-reduce:animate-none" />
      </div>
    );
  }
  const { wanted, lists, tickets, locale } = saved;
  const list = lists.find(({ path }) => path === wanted);
  const ticket = tickets.find((one) => ticketPath(one.ticket.bookingId) === wanted);
  return (
    <LocaleProvider locale={locale}>
      <div lang={LOCALE_TAGS[locale]} className="contents">
        <Toaster>
          <ArrivalSender />
          {list ? <SavedDesk list={list} /> : ticket ? <SavedTicketView saved={ticket} /> : <SavedIndex saved={saved} />}
          {(list || ticket) && lists.length + tickets.length > 1 ? (
            <a href={OFFLINE_PATH} className={`justify-self-start text-base ${LINK}`}>
              {OFFLINE_COPY[locale].all}
            </a>
          ) : null}
        </Toaster>
      </div>
    </LocaleProvider>
  );
}

function SavedDesk({ list }: { list: SavedList }) {
  const { canReach } = useDoorState();
  const { eventId, path, endsAt, locale } = list;
  const [guests, setGuests] = useState(list.guests);
  useEffect(() => {
    void sendArrivals(eventId);
  }, [eventId]);
  return (
    <>
      <div className="grid gap-1">
        <h1 className="font-title text-4xl md:text-5xl">{CHECK_IN_COPY[locale].title}</h1>
        <p className="text-lg text-muted">{list.title}</p>
      </div>
      {canReach ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-4 ring-1 ring-rule">
          <p className="text-base font-semibold">{DOOR_COPY[locale].backOnline}</p>
          <a href={livePath(path)} className={actionClassName("primary")}>
            {OFFLINE_COPY[locale].openLive}
          </a>
        </div>
      ) : null}
      <CheckInDesk
        event={{ eventId, path, endsAt, savedAt: new Date(list.savedAt).toISOString() }}
        guests={guests}
        keeping="ready"
        createReader={createReader}
        // Another tab may have let them in, so read who is in from the saved list again.
        onChange={() => setGuests((before) => readLists().find((one) => one.eventId === eventId)?.guests ?? before)}
      />
    </>
  );
}

function SavedTicketView({ saved: { ticket, locale } }: { saved: SavedTicket }) {
  const copy = OFFLINE_COPY[locale];
  return (
    <div className="mx-auto grid w-full max-w-md gap-6">
      <TicketCard ticket={ticket} locale={locale} />
      <p className="text-base text-muted">
        {copy.ticketOffline}{" "}
        <a href={livePath(ticketPath(ticket.bookingId))} className={LINK}>
          {copy.tryAgain}
        </a>
      </p>
    </div>
  );
}

function SavedIndex({ saved: { wanted, lists, tickets, locale } }: { saved: SavedHere }) {
  const copy = OFFLINE_COPY[locale];
  return (
    <>
      <div className="grid gap-2">
        <h1 className="font-title text-4xl md:text-5xl">{copy.title}</h1>
        <p className="text-lg text-muted">{wanted ? copy.missing : copy.body}</p>
      </div>
      {lists.length + tickets.length === 0 ? <p className="text-base">{copy.nothing}</p> : null}
      <SavedLinks title={copy.lists}>
        {lists.map((list) => (
          <SavedLink key={list.eventId} href={savedPath(list.path)} title={list.title} detail={DOOR_COPY[locale].ready(formatTime(new Date(list.savedAt).toISOString(), locale))} />
        ))}
      </SavedLinks>
      <SavedLinks title={copy.tickets}>
        {tickets.map(({ ticket }) => (
          <SavedLink key={ticket.bookingId} href={savedPath(ticketPath(ticket.bookingId))} title={ticket.title} detail={`${formatShortDate(ticket.startsAt, locale)}, ${formatTime(ticket.startsAt, locale)}`} />
        ))}
      </SavedLinks>
      <a href={wanted ? livePath(wanted) : "/"} className={actionClassName("quiet", "justify-self-start")}>
        {copy.tryAgain}
      </a>
    </>
  );
}

function SavedLinks({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      <ul className="grid divide-y divide-rule border-y border-rule">{children}</ul>
    </section>
  );
}

function SavedLink({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <li className="grid gap-0.5 py-3">
      <a href={href} className={`justify-self-start text-lg ${LINK}`}>
        {title}
      </a>
      <span className="text-base text-muted">{detail}</span>
    </li>
  );
}
