import { useSyncExternalStore } from "react";
import { isStillNeeded, withArrivals, type DoorGuest, type SavedList, type SavedTicket, type UnsentArrival } from "@/lib/tickets/offline";

/**
 * What a phone keeps to check guests in, and to show a ticket, without internet (MED-91). Browser
 * only. It is in localStorage: small, and still there after a reload. Each arrival has its own
 * key, so two tabs can't overwrite each other's.
 */

const LIST = "meda.v1.list.";
const TICKET = "meda.v1.ticket.";
const ARRIVAL = "meda.v1.arrival.";

/** Every key with this prefix, or none where the browser refuses storage. */
function keysOf(prefix: string): string[] {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(prefix));
  } catch {
    return [];
  }
}

function read<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

/** False when the phone refuses it: full, or a private window without storage. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const readAll = <T>(prefix: string): T[] => keysOf(prefix).flatMap((key) => read<T>(key) ?? []);
const remove = (keys: string[]) => keys.forEach((key) => localStorage.removeItem(key));

/** `trouble` is why unsent arrivals can't be sent though Meda can be reached. */
export type DoorState = { unsent: UnsentArrival[]; canReach: boolean; trouble: null | "signed-out" | "refused" };

const NOTHING: DoorState = { unsent: [], canReach: true, trouble: null };
let state: DoorState | null = null;
const listeners = new Set<() => void>();

function readUnsent(): UnsentArrival[] {
  return readAll<UnsentArrival>(ARRIVAL).sort((a, b) => a.at - b.at);
}

export function doorState(): DoorState {
  state ??= { ...NOTHING, unsent: readUnsent() };
  return state;
}

export function updateDoor(change: Partial<DoorState> = {}): void {
  state = { ...doorState(), unsent: readUnsent(), ...change };
  listeners.forEach((listener) => listener());
}

/** Another tab saved or sent an arrival. */
const onOtherTab = () => updateDoor();

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onOtherTab);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onOtherTab);
  };
}

/** The arrivals not yet sent, and whether Meda can be reached. */
export function useDoorState(): DoorState {
  return useSyncExternalStore(subscribe, doorState, () => NOTHING);
}

/** Keeps an arrival until it is sent. False when the phone can't. */
export function keepArrival(arrival: UnsentArrival): boolean {
  const isKept = write(ARRIVAL + arrival.id, arrival);
  updateDoor();
  return isKept;
}

export function forgetArrivals(ids: readonly string[]): void {
  remove(ids.map((id) => ARRIVAL + id));
}

/** Lists and tickets of whoever used this phone before. */
function forgetOthers(owner: string): void {
  const others = [...keysOf(LIST), ...keysOf(TICKET)].filter((key) => read<{ owner?: string }>(key)?.owner !== owner);
  remove(others);
}

export function saveList(list: SavedList): boolean {
  forgetOthers(list.owner);
  return write(LIST + list.eventId, list);
}

export function saveTicket(saved: SavedTicket): boolean {
  forgetOthers(saved.owner);
  return write(TICKET + saved.ticket.bookingId, saved);
}

export const readLists = () => readAll<SavedList>(LIST).sort((a, b) => a.endsAt - b.endsAt);
export const readTickets = () => readAll<SavedTicket>(TICKET).sort((a, b) => a.endsAt - b.endsAt);

/** Marks guests as in on the saved list, so it still knows once their arrivals are sent and forgotten. */
export function markOnList(eventId: string, arrivedAt: ReadonlyMap<string, string>): void {
  const list = read<SavedList>(LIST + eventId);
  if (!list || arrivedAt.size === 0) return;
  write(LIST + eventId, { ...list, guests: withArrivals(list.guests, arrivedAt) });
}

/** Puts a guest Meda just confirmed on the saved list as in. Someone who booked late isn't on it yet. */
export function putOnList(eventId: string, guest: DoorGuest & { checkedInAt: string }): void {
  const list = read<SavedList>(LIST + eventId);
  if (!list) return;
  if (list.guests.some(({ bookingId }) => bookingId === guest.bookingId)) markOnList(eventId, new Map([[guest.bookingId, guest.checkedInAt]]));
  else write(LIST + eventId, { ...list, guests: [...list.guests, guest] });
}

/** Deletes what is no longer needed. */
export function tidyDoor(now: number): void {
  const unsent = readUnsent();
  remove(unsent.filter((arrival) => !isStillNeeded(arrival, true, now)).map(({ id }) => ARRIVAL + id));
  const unsentEvents = new Set(unsent.map(({ eventId }) => eventId));
  remove(readLists().filter((list) => !isStillNeeded(list, unsentEvents.has(list.eventId), now)).map(({ eventId }) => LIST + eventId));
  remove(readTickets().filter((saved) => !isStillNeeded(saved, false, now)).map(({ ticket }) => TICKET + ticket.bookingId));
  updateDoor();
}

/** On signing out: the lists and tickets go. Arrivals stay, since nobody else has them. */
export function forgetSaved(): void {
  remove([...keysOf(LIST), ...keysOf(TICKET)]);
}
