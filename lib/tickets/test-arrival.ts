import { randomUUID } from "node:crypto";
import type { Arrival } from "@/lib/tickets/arrivals";

/** A guest at the door right now, for tests. */
export function guestAtDoor(ticket: Arrival["ticket"], values: Partial<Arrival> = {}): Arrival {
  return { id: randomUUID(), ticket, agoMs: 0, admitted: false, ...values };
}
