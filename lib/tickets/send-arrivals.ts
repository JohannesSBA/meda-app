import { checkInApi } from "@/lib/routes";
import { MAX_ARRIVALS, type Arrival, type ArrivalAnswer } from "@/lib/tickets/arrivals";
import { doorState, forgetArrivals, markOnList, putOnList, updateDoor } from "@/lib/tickets/door-store";
import { hashTicketCode, type UnsentArrival } from "@/lib/tickets/offline";
import { splitTicketCode } from "@/lib/tickets/rules";

/** Sends arrivals from a phone to Meda (MED-91). Browser only. */

export type SendResult =
  | { kind: "answered"; answers: ArrivalAnswer[] }
  /** No internet, a network that answers for Meda, or Meda is down: let guests in from the saved list. */
  | { kind: "unreachable" }
  | { kind: "signed-out" }
  /** `message` is Meda's own words for the person, when it has some. */
  | { kind: "refused"; message: string | null };

const SEND_TIMEOUT_MS = 20_000;

async function post(eventId: string, arrivals: Arrival[], timeoutMs: number): Promise<SendResult> {
  try {
    const response = await fetch(checkInApi(eventId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ arrivals }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status >= 500) return { kind: "unreachable" };
    if (response.status === 401) return { kind: "signed-out" };
    // A café's sign-in page answers too, but not with this.
    const body = (await response.json()) as { answers?: ArrivalAnswer[]; error?: string };
    if (!response.ok) return { kind: "refused", message: body.error ?? null };
    return Array.isArray(body.answers) ? { kind: "answered", answers: body.answers } : { kind: "unreachable" };
  } catch {
    return { kind: "unreachable" };
  }
}

/** Keeps the saved list right about everyone Meda says is in, so it still knows once their arrival is forgotten. */
async function noteAnswers(eventId: string, arrivals: Arrival[], answers: ArrivalAnswer[]): Promise<void> {
  for (const answer of answers) {
    const arrival = arrivals.find(({ id }) => id === answer.id);
    if (!arrival || !answer.ok) continue;
    const { ticket, agoMs } = arrival;
    const checkedInAt = answer.alreadyAt ?? new Date(Date.now() - agoMs).toISOString();
    if ("bookingId" in ticket) markOnList(eventId, new Map([[ticket.bookingId, checkedInAt]]));
    const parts = "code" in ticket ? splitTicketCode(ticket.code) : null;
    if (parts && "code" in ticket) putOnList(eventId, { bookingId: parts.bookingId, name: answer.name, spots: answer.spots, hash: await hashTicketCode(ticket.code), checkedInAt });
  }
}

/** Sends arrivals and remembers whether Meda could be reached. An empty list only finds that out. */
export async function postArrivals(eventId: string, arrivals: Arrival[], timeoutMs = SEND_TIMEOUT_MS): Promise<SendResult> {
  const result = await post(eventId, arrivals, timeoutMs);
  if (result.kind === "answered") await noteAnswers(eventId, arrivals, result.answers);
  updateDoor({ canReach: result.kind !== "unreachable", ...(result.kind === "signed-out" ? { trouble: "signed-out" as const } : {}) });
  return result;
}

const toSend = ({ id, ticket, at }: UnsentArrival): Arrival => ({ id, ticket, agoMs: Date.now() - at, admitted: true });

/** Sends one event's arrivals, a batch at a time. */
async function sendEvent(eventId: string): Promise<SendResult["kind"]> {
  for (;;) {
    const batch = doorState().unsent.filter((arrival) => arrival.eventId === eventId).slice(0, MAX_ARRIVALS);
    const result = await postArrivals(eventId, batch.map(toSend));
    if (result.kind !== "answered") return result.kind;
    const answered = new Set(result.answers.map(({ id }) => id));
    const sent = batch.filter(({ id }) => answered.has(id));
    forgetArrivals(sent.map(({ id }) => id));
    updateDoor({ trouble: null });
    if (sent.length < MAX_ARRIVALS) return "answered";
  }
}

async function sendAll(openEventId?: string): Promise<void> {
  const events = new Set([...(openEventId ? [openEventId] : []), ...doorState().unsent.map(({ eventId }) => eventId)]);
  for (const eventId of events) {
    const outcome = await sendEvent(eventId);
    if (outcome === "unreachable" || outcome === "signed-out") return;
    if (outcome === "refused") updateDoor({ trouble: "refused" });
  }
}

let sending: Promise<void> | null = null;

/**
 * Sends every arrival this phone still has, once at a time however many screens ask. With
 * `openEventId` it asks Meda even when there is nothing to send, to find out if the internet is back.
 */
export function sendArrivals(openEventId?: string): Promise<void> {
  sending ??= sendAll(openEventId).finally(() => {
    sending = null;
  });
  return sending;
}
